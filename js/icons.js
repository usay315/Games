// UI-2 アイコン（docs/ui-look.md）：OS の 絵文字を やめて、ゲーム 自前の 絵に そろえる
// ・きまり：48 ますの 絵。ふちは 紺（#131c31）で 外に 3。色は 2つ（明るい・かげ）＋ 白い 光
//   ふち（bk）を ぜんぶ 先に 描いてから 色（fc）を のせるので、つながった 部品は 1まいの シールのように 見える
// ・icon(name)：HTML に そのまま 入れる <svg>（大きさは 文字に あわせる：CSS の .ico）
// ・iconAt(name, x, y, size)：<svg> の 中に 入れる（トーナメント表）
// ・iconURL(name, px)：canvas に 描く ための 絵（スタジアムの 旗・ずかんの 名札）
// ・fillIcons(root)：index.html の <i data-ic="名前"></i> に 絵を 入れる
// ★☆♥●○▲ は 文字の まま（フォントの ふちどりが きく）
const L = '#131c31';
const K = {
  y: '#ffd23f',
  yS: '#f0a416',
  o: '#ff8a1f',
  oS: '#d9600f',
  r: '#ff4f5e',
  rS: '#cc2f45',
  p: '#ff6fae',
  pS: '#d9478a',
  b: '#3fa9ff',
  bS: '#1f78d1',
  sky: '#9fe0ff',
  g: '#4fd17a',
  gS: '#259e53',
  v: '#9b6bff',
  vS: '#6c45d1',
  w: '#ffffff',
  wS: '#c9d6ea',
  bz: '#eaa066',
  bzS: '#b4672f',
  sv: '#e8eef8',
  svS: '#9fb0c9',
  gd: '#ffd23f',
  gdS: '#e0960f',
  ball: '#dcf24e',
  ballS: '#a9c41e',
  skin: '#ffc48a',
  skinS: '#e48f52',
  sand: '#ffd98a',
  sandS: '#e9ad4f',
};
const n1 = (v) => +v.toFixed(2);
// 形（path の d）
const O = (cx, cy, r) => `M${n1(cx - r)} ${cy}a${r} ${r} 0 1 0 ${n1(2 * r)} 0a${r} ${r} 0 1 0 ${n1(-2 * r)} 0z`;
const E = (cx, cy, rx, ry) =>
  `M${n1(cx - rx)} ${cy}a${rx} ${ry} 0 1 0 ${n1(2 * rx)} 0a${rx} ${ry} 0 1 0 ${n1(-2 * rx)} 0z`;
const RR = (x, y, w, h, r) =>
  `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z`;
const low = (cx, cy, r, k = 0.55) =>
  `M${n1(cx - r)} ${cy}a${r} ${r} 0 0 0 ${n1(2 * r)} 0a${r} ${n1(r * k)} 0 0 1 ${n1(-2 * r)} 0z`; // 丸の 下の かげ
const pt = (cx, cy, r, deg) => {
  const a = (deg * Math.PI) / 180;
  return `${n1(cx + r * Math.cos(a))} ${n1(cy + r * Math.sin(a))}`;
};
const arc = (cx, cy, r, a0, a1) => `M${pt(cx, cy, r, a0)}A${r} ${r} 0 0 1 ${pt(cx, cy, r, a1)}`;
const star = (cx, cy, R, r, n = 5, rot = -90) =>
  `M${Array.from({ length: n * 2 }, (_, i) => pt(cx, cy, i % 2 ? r : R, rot + (i * 180) / n)).join('L')}z`;
const spark = (cx, cy, s) =>
  `M${cx} ${cy - s}Q${cx} ${cy} ${cx + s} ${cy}Q${cx} ${cy} ${cx} ${cy + s}Q${cx} ${cy} ${cx - s} ${cy}Q${cx} ${cy} ${cx} ${cy - s}z`;
const bevel = (cx, cy, R, r, c) =>
  Array.from({ length: 5 }, (_, i) =>
    fc(`M${cx} ${cy}L${pt(cx, cy, R, -90 + i * 72)}L${pt(cx, cy, r, -54 + i * 72)}Z`, c),
  ).join(''); // 星の うでの 半分を かげに
const drop = (x, y) =>
  `M${x} ${y - 5}C${x + 4} ${y} ${x + 3.2} ${y + 4} ${x} ${y + 4}C${x - 3.2} ${y + 4} ${x - 4} ${y} ${x} ${y - 5}z`;
// 描きかた
const bk = (d) => `<path d="${d}" fill="${L}" stroke="${L}" stroke-width="6" stroke-linejoin="round"/>`; // ふち（外に 3）
const fc = (d, c) => `<path d="${d}" fill="${c}"/>`;
const ln = (d, w = 2.6, c = L, cap = 'round') =>
  `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="${cap}" stroke-linejoin="round"/>`;
const hl = (d, w = 2.6) => ln(d, w, '#fff');
const tbB = (d, w) => ln(d, w + 6, L); // 太い 線の ふち
const tbF = (d, w, c) => ln(d, w, c);
const dotO = (cx, cy, r, c) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${c}" stroke="${L}" stroke-width="2"/>`;
const hiC = (cx, cy, r) => hl(arc(cx, cy, r * 0.7, 196, 248)); // 丸の 左上の 光

// ---- 部品（いくつかの 絵で つかう） ----
const ballArt = (cx, cy, r) => ({
  b: bk(O(cx, cy, r)),
  f:
    fc(O(cx, cy, r), K.ball) +
    fc(low(cx, cy, r), K.ballS) +
    ln(
      `M${n1(cx - r * 0.72)} ${n1(cy - r * 0.6)}Q${n1(cx - r * 0.28)} ${cy} ${n1(cx - r * 0.72)} ${n1(cy + r * 0.6)}`,
      r * 0.19,
      '#fff',
      'butt',
    ) +
    ln(
      `M${n1(cx + r * 0.72)} ${n1(cy - r * 0.6)}Q${n1(cx + r * 0.28)} ${cy} ${n1(cx + r * 0.72)} ${n1(cy + r * 0.6)}`,
      r * 0.19,
      '#fff',
      'butt',
    ) +
    hiC(cx, cy, r),
});
const NUM = {
  1: 'M21.6 26.6L25 24.4V35.6',
  2: 'M20.6 27.2Q21 24 24.6 24Q28.2 24 28.2 27Q28.2 29.6 20.6 35.6H28.6',
  3: 'M20.8 24.6H27.8L23.8 29Q28.8 29 28.8 32.4Q28.8 35.8 24.6 35.8Q21.6 35.8 20.6 33.6',
};
const medal = (c, cS, mark) => {
  const sL = 'M11 4H20.5L27 20H17.5Z';
  const sR = 'M37 4H27.5L21 20H30.5Z';
  const disc = O(24, 30.5, 13);
  return (
    bk(sL) +
    bk(sR) +
    bk(disc) +
    fc(sL, K.b) +
    fc(sR, K.r) +
    ln('M14.5 6.5L20 19', 2, 'rgba(255,255,255,.5)') +
    fc(disc, c) +
    fc(low(24, 30.5, 13), cS) +
    ln(O(24, 30.5, 9.4), 2, cS) +
    (mark === 'star' ? fc(star(24, 30.5, 7.4, 3.3), L) + fc(star(24, 30.5, 4.6, 2), c) : ln(NUM[mark], 2.8)) +
    hiC(24, 30.5, 13)
  );
};
const cupArt = (c, cS) => {
  const bowl = 'M12.5 7H35.5V16.5Q35.5 29.5 24 29.5Q12.5 29.5 12.5 16.5Z';
  const hL = 'M13 11.5H10Q6.5 11.5 6.8 16Q7.2 21.5 14 22.5';
  const hR = 'M35 11.5H38Q41.5 11.5 41.2 16Q40.8 21.5 34 22.5';
  const stem = 'M21 28H27L26.4 34.5H21.6Z';
  const base = RR(13.5, 34, 21, 8, 3);
  return (
    tbB(hL, 3.4) +
    tbB(hR, 3.4) +
    bk(bowl) +
    bk(stem) +
    bk(base) +
    tbF(hL, 3.4, c) +
    tbF(hR, 3.4, c) +
    fc(stem, cS) +
    fc(base, c) +
    fc('M13.5 38.5H34.5V39A3 3 0 0 1 31.5 42H16.5A3 3 0 0 1 13.5 39Z', cS) +
    fc(bowl, c) +
    fc('M12.6 17.5Q13.5 29.5 24 29.5Q34.5 29.5 35.4 17.5Q31 24.5 24 24.5Q17 24.5 12.6 17.5Z', cS) +
    fc(star(24, 15.5, 5.2, 2.3), cS) +
    hl('M16.5 10.5V18.5') +
    ln('M13 34H35', 2.2)
  );
};
const lockArt = (open, body) => {
  const sh = open ? 'M32 21V12.5A8 8 0 0 0 16 12.5V14.5' : 'M16 21V16A8 8 0 0 1 32 16V21';
  const b = RR(9, 20, 30, 23, 5);
  return `${
    tbB(sh, 4.6) +
    bk(b) +
    tbF(sh, 4.6, K.sv) +
    fc(b, body[0]) +
    fc('M9 36H39V38A5 5 0 0 1 34 43H14A5 5 0 0 1 9 38Z', body[1])
  }<circle cx="24" cy="29.5" r="3.3" fill="${L}"/>${fc(
    RR(22.5, 30, 3, 7.5, 1.4),
    L,
  )}${hl('M13 32V25.5Q13 24 14.5 24')}`;
};
const canopy = (c, stripe) => {
  const d = 'M6 22Q7 6 24 6Q41 6 42 22Q37.5 18.5 33 22Q28.5 18.5 24 22Q19.5 18.5 15 22Q10.5 18.5 6 22Z';
  return {
    b: bk(d),
    f:
      fc(d, c) +
      fc('M24 6.5L15 22Q19.5 18.5 24 22Z', stripe) +
      fc('M24 6.5Q36 8 42 21.6Q37.5 18.5 33 22Z', stripe) +
      hl('M11 15Q13 10.5 17 9'),
  };
};

// ---- 絵（名前 → 中身） ----
const ICONS = {
  // ボール・テニス
  ball: () => {
    const a = ballArt(24, 24, 16.5);
    return a.b + a.f;
  },
  racket: () => {
    const head = E(0, 0, 9.5, 12);
    const g = (s) => `<g transform="translate(21 19) rotate(-28)">${s}</g>`;
    const strings =
      [-5, 0, 5]
        .map((x) => `M${x} ${-n1(Math.sqrt(1 - (x / 9.5) ** 2) * 11)}V${n1(Math.sqrt(1 - (x / 9.5) ** 2) * 11)}`)
        .join('') +
      [-6, 0, 6]
        .map((y) => `M${-n1(Math.sqrt(1 - (y / 12) ** 2) * 8.5)} ${y}H${n1(Math.sqrt(1 - (y / 12) ** 2) * 8.5)}`)
        .join('');
    const handle = 'M0 12V26';
    const a = ballArt(38.5, 10, 6);
    return (
      g(tbB(head, 3.6) + tbB(handle, 5.4) + tbB('M-4 11L0 14L4 11', 3)) +
      a.b +
      g(
        fc(head, 'rgba(255,255,255,.18)') +
          ln(strings, 1.3, 'rgba(255,255,255,.75)') +
          tbF(head, 3.6, K.p) +
          tbF('M-4 11L0 14L4 11', 3, K.p) +
          tbF(handle, 5.4, K.v) +
          ln('M-2.7 18.5L2.7 17M-2.7 23L2.7 21.5', 1.4, K.vS),
      ) +
      a.f
    );
  },
  // 練習
  beginner: () => {
    const l = 'M10 8L24 16V42L10 30Z';
    const r = 'M24 16L38 8V30L24 42Z';
    return bk(l) + bk(r) + fc(l, K.y) + fc(r, K.g) + ln('M24 16V42', 2.4) + hl('M13.5 14V27');
  },
  target: () =>
    bk(O(24, 24, 17.5)) +
    fc(O(24, 24, 17.5), K.r) +
    fc(low(24, 24, 17.5), K.rS) +
    fc(O(24, 24, 12.5), K.w) +
    fc(O(24, 24, 8), K.r) +
    fc(O(24, 24, 3.4), K.w) +
    hiC(24, 24, 17.5),
  bullseye: () =>
    bk(O(21, 27, 15)) +
    fc(O(21, 27, 15), K.r) +
    fc(low(21, 27, 15), K.rS) +
    fc(O(21, 27, 10.6), K.w) +
    fc(O(21, 27, 6.6), K.r) +
    fc(O(21, 27, 2.6), K.w) +
    hiC(21, 27, 15) +
    tbB('M22 26L40 8', 2.6) +
    tbB('M33.5 8L37.5 10.5L39.5 15M36.5 5L40.5 7.5L42.5 12', 2.6) +
    tbF('M22 26L40 8', 2.6, K.svS) +
    tbF('M33.5 8L37.5 10.5L39.5 15M36.5 5L40.5 7.5L42.5 12', 2.6, K.y),
  loop: () => {
    const t1 = 'M10 26C10 17 16 12 24 12H29';
    const a1 = 'M28 4.5L39 12L28 19.5Z';
    const t2 = 'M38 22C38 31 32 36 24 36H19';
    const a2 = 'M20 28.5L9 36L20 43.5Z';
    return (
      tbB(t1, 5) +
      tbB(t2, 5) +
      bk(a1) +
      bk(a2) +
      tbF(t1, 5, K.g) +
      tbF(t2, 5, K.g) +
      fc(a1, K.g) +
      fc(a2, K.g) +
      hl('M12.8 21C13.8 17.5 16.5 15 20 14.4', 2)
    );
  },
  // メニュー・ボタン
  dice: () => {
    const r = RR(9, 9, 30, 30, 7);
    const pip = (x, y, c = L) => `<circle cx="${x}" cy="${y}" r="3.1" fill="${c}"/>`;
    return `<g transform="rotate(-12 24 24)">${
      bk(r) +
      fc(r, K.wS) +
      fc(RR(9, 9, 30, 26.5, 7), K.w) +
      pip(16.5, 16) +
      pip(31.5, 16) +
      pip(24, 22.2, K.r) +
      pip(16.5, 28.5) +
      pip(31.5, 28.5) +
      hl('M12.8 20V15.5Q12.8 12.8 15.5 12.8H19', 2.2)
    }</g>`;
  },
  book: () => {
    const cover = 'M4.5 13V39Q15 35.5 24 40Q33 35.5 43.5 39V13Z';
    const pl = 'M24 12Q15.5 7.5 7.5 10.5V35Q15.5 32.5 24 36.5Z';
    const pr = 'M24 12Q32.5 7.5 40.5 10.5V35Q32.5 32.5 24 36.5Z';
    const lines =
      'M11.5 16Q15.5 14.8 20 16.6M11.5 21.5Q15.5 20.3 20 22.1M11.5 27Q15.5 25.8 20 27.6M28 16.6Q32.5 14.8 36.5 16M28 22.1Q32.5 20.3 36.5 21.5M28 27.6Q32.5 25.8 36.5 27';
    return (
      bk(cover) +
      fc(cover, K.b) +
      fc('M4.5 33V39Q15 35.5 24 40Q33 35.5 43.5 39V33Z', K.bS) +
      fc(pl, K.w) +
      fc(pr, K.w) +
      ln(lines, 2, K.wS) +
      ln(pl, 2.2) +
      ln(pr, 2.2)
    );
  },
  lock: () => lockArt(false, [K.y, K.yS]),
  unlock: () => lockArt(true, [K.g, K.gS]),
  swap: () => {
    const t1 = 'M8 16H31';
    const a1 = 'M30 9L40 16L30 23Z';
    const t2 = 'M40 32H17';
    const a2 = 'M18 25L8 32L18 39Z';
    return tbB(t1, 5) + tbB(t2, 5) + bk(a1) + bk(a2) + tbF(t1, 5, K.w) + tbF(t2, 5, K.w) + fc(a1, K.w) + fc(a2, K.w);
  },
  check: () =>
    tbB('M9 25L19.5 35.5L39 13', 6.5) + tbF('M9 25L19.5 35.5L39 13', 6.5, K.g) + hl('M11.5 25.3L18 31.8', 1.8),
  puzzle: () => {
    const d = 'M9 15H19.5A5.5 5.5 0 1 1 28.5 15H38V21.5A5.5 5.5 0 1 1 38 30.5V40H9V31A5 5 0 1 0 9 22Z';
    return bk(d) + fc(d, K.v) + fc('M9 34.5H38V40H9Z', K.vS) + hl('M12.8 18.8H16.5M12.8 18.8V20');
  },
  party: () => {
    const cone = 'M7 42L16 17L31 32Z';
    const mouth = `<ellipse cx="23.5" cy="24.5" rx="10.6" ry="3.6" transform="rotate(45 23.5 24.5)" fill="${K.o}" stroke="${L}" stroke-width="2.4"/>`;
    return `${
      tbB('M31 17Q35 11 41 13', 2.6) +
      tbB('M33 26Q38 24 41 28', 2.6) +
      bk(cone) +
      tbF('M31 17Q35 11 41 13', 2.6, K.r) +
      tbF('M33 26Q38 24 41 28', 2.6, K.b) +
      fc(cone, K.y) +
      ln('M11 30.8L17.8 37.5M13.8 23.3L25 34.5', 3.2, K.p, 'butt') +
      mouth +
      dotO(36, 8, 2.6, K.g) +
      dotO(42, 20, 2.4, K.p) +
      dotO(27, 7, 2.2, K.sky)
    }<rect x="21" y="10" width="4.5" height="4.5" rx="1" transform="rotate(25 23 12)" fill="${K.r}" stroke="${L}" stroke-width="2"/>`;
  },
  // コイン（js/coins.js）：金の まるに 星
  coin: () => {
    const d = O(24, 24, 18);
    return (
      bk(d) +
      fc(d, K.gd) +
      fc(low(24, 24, 18), K.gdS) +
      ln(O(24, 24, 13), 2.4, K.gdS) +
      fc(star(24, 25, 8, 3.6), K.gdS) +
      fc(star(24, 24, 8, 3.6), '#fff3b0') +
      hiC(24, 24, 18)
    );
  },
  // なかまカプセル（js/capsule.js）：ななめの カプセル（上は 赤・下は 白・まん中に 紺の 帯）と キラッ
  capsule: () => {
    const d = O(24, 26, 16);
    const top = 'M8 26A16 16 0 0 1 40 26Z';
    const bot = 'M8 26A16 16 0 0 0 40 26Z';
    return (
      `<g transform="rotate(-24 24 26)">${bk(d)}${fc(top, K.r)}${fc('M8 26A16 16 0 0 1 40 26A16 9 0 0 0 8 26Z', K.rS)}${fc(bot, K.w)}${fc(low(24, 26, 16), K.wS)}` +
      `${ln('M8.6 26H39.4', 3.2)}${hiC(24, 26, 16)}</g>${bk(spark(39, 9, 6))}${fc(spark(39, 9, 6), K.y)}`
    );
  },
  // へんしんチケット（12/14・カプセルの おまけ）：ななめの チケット（左右に まるい きりかけ）・ピンクと 金・星・きりとり線
  ticket: () => {
    const d = 'M6 14H42V20.5A3.5 3.5 0 0 0 42 27.5V34H6V27.5A3.5 3.5 0 0 0 6 20.5Z';
    const sh = 'M6 29H42V34H6Z';
    return (
      `<g transform="rotate(-14 24 24)">${bk(d)}${fc(d, K.p)}${fc(sh, K.pS)}${fc('M31 14H42V20.5A3.5 3.5 0 0 0 42 27.5V34H31Z', K.y)}${fc('M31 29H42V34H31Z', K.yS)}` +
      `${ln('M31 16.5V18.5M31 22.5V25.5M31 29.5V31.5', 2.2)}${fc(star(18.5, 23.5, 6.4, 2.9), '#fff')}${hl('M9.5 17.5H17', 2.2)}</g>${bk(
        spark(40, 8, 5.5),
      )}${fc(spark(40, 8, 5.5), K.y)}`
    );
  },
  // メダル・カップ・おうかん
  medal: () => medal(K.gd, K.gdS, 'star'),
  gold: () => medal(K.gd, K.gdS, 1),
  silver: () => medal(K.sv, K.svS, 2),
  bronze: () => medal(K.bz, K.bzS, 3),
  cup: () => cupArt(K.gd, K.gdS),
  cupG: () => cupArt(K.gd, K.gdS),
  cupS: () => cupArt(K.sv, K.svS),
  cupB: () => cupArt(K.bz, K.bzS),
  crown: () => {
    const body = 'M7 18L15 26L24 13L33 26L41 18L39 38H9Z';
    const balls = [
      [7, 17],
      [24, 11.5],
      [41, 17],
    ];
    return (
      balls.map(([x, y]) => bk(O(x, y, 3.2))).join('') +
      bk(body) +
      balls.map(([x, y]) => fc(O(x, y, 3.2), K.gd)).join('') +
      fc(body, K.gd) +
      fc('M8.3 30.5H39.7L39 38H9Z', K.gdS) +
      ln('M8.3 30.5H39.7', 2.4) +
      dotO(16, 34.3, 2, K.r) +
      dotO(24, 34.3, 2.3, K.b) +
      dotO(32, 34.3, 2, K.r) +
      hl('M12 23.5L11 28')
    );
  },
  rosette: () => {
    const P = Array.from({ length: 12 }, (_, i) => pt(24, 19, 12.6, -90 + i * 30));
    const ros = `M${P[0]}${P.map((_, i) => `A3.6 3.6 0 0 1 ${P[(i + 1) % 12]}`).join('')}Z`;
    const tL = 'M17.5 26L13 44L18.5 41L21.5 45L25 29Z';
    const tR = 'M30.5 26L35 44L29.5 41L26.5 45L23 29Z';
    return (
      bk(tL) +
      bk(tR) +
      bk(ros) +
      fc(tL, K.b) +
      fc(tR, K.bS) +
      fc(ros, K.r) +
      fc(O(24, 19, 8.6), K.gd) +
      ln(O(24, 19, 8.6), 2.2) +
      fc(star(24, 19.4, 5.6, 2.5), K.gdS) +
      hl(arc(24, 19, 6, 200, 250), 2)
    );
  },
  // トロフィー
  burst: () => {
    const R = [19.5, 9, 17, 10, 20, 9, 16.5, 10, 19.5, 8.5, 17, 10, 20, 9, 16.5, 10];
    const out = `M${R.map((r, i) => pt(24, 24, r, -90 + i * 22.5)).join('L')}Z`;
    const inn = `M${R.map((r, i) => pt(24, 24.5, r * 0.52, -90 + i * 22.5)).join('L')}Z`;
    return bk(out) + fc(out, K.o) + fc(inn, K.y);
  },
  stadium: () => {
    const body = 'M5 19V30Q5 39.5 24 39.5Q43 39.5 43 30V19Z';
    const top = E(24, 19, 19, 8);
    return (
      tbB('M9 17V7', 2.4) +
      tbB('M39 17V7', 2.4) +
      bk('M9 7L15 9.5L9 12Z') +
      bk('M39 7L33 9.5L39 12Z') +
      bk(body) +
      bk(top) +
      tbF('M9 17V7', 2.4, K.sv) +
      tbF('M39 17V7', 2.4, K.sv) +
      fc('M9 7L15 9.5L9 12Z', K.r) +
      fc('M39 7L33 9.5L39 12Z', K.y) +
      fc(body, K.b) +
      fc('M5 30Q5 39.5 24 39.5Q43 39.5 43 30V33Q43 39.5 24 39.5Q5 39.5 5 33Z', K.bS) +
      ln('M5 25.5Q24 34 43 25.5', 2, K.bS) +
      fc(top, K.sv) +
      fc(E(24, 20, 13, 4.8), K.g) +
      ln(E(24, 20, 13, 4.8), 2) +
      ln('M24 15.6V24.4', 1.6, '#fff')
    );
  },
  beach: () => {
    const sand = 'M3.5 43Q8 33.5 24 34Q40 33.5 44.5 43Z';
    const c = canopy(K.r, K.w);
    return (
      bk(sand) +
      tbB('M25 21L22 39', 2.6) +
      c.b +
      fc(sand, K.sand) +
      fc('M4.5 41Q24 37.5 43.5 41L44.5 43H3.5Z', K.sandS) +
      tbF('M25 21L22 39', 2.6, K.sv) +
      c.f
    );
  },
  rainbow: () => {
    const a = (r) => `M${24 - r} 36A${r} ${r} 0 0 1 ${24 + r} 36`;
    const cl = (x, s) => [
      O(x - 4 * s, 37.5, 3.8 * s),
      O(x + 0.5 * s, 35, 5 * s),
      O(x + 5 * s, 38, 3.6 * s),
      RR(x - 7.5 * s, 37.5, 16 * s, 4.5, 2.2),
    ];
    const clouds = [...cl(8.5, 1), ...cl(39.5, -1)];
    return (
      ln(a(12.5), 17, L, 'butt') +
      clouds.map(bk).join('') +
      ln(a(16.7), 3.5, K.r, 'butt') +
      ln(a(12.5), 3.5, K.y, 'butt') +
      ln(a(8.3), 3.5, K.b, 'butt') +
      clouds.map((d) => fc(d, K.w)).join('')
    );
  },
  bigstar: () => {
    const s = star(24, 26, 17, 8);
    return (
      bk(s) +
      bk(spark(40, 9, 5.5)) +
      bk(spark(8, 10, 4.2)) +
      bk(spark(41.5, 38, 3.6)) +
      fc(s, K.y) +
      bevel(24, 26, 17, 8, '#ffbe2a') +
      fc(spark(40, 9, 5.5), K.w) +
      fc(spark(8, 10, 4.2), K.sky) +
      fc(spark(41.5, 38, 3.6), K.y) +
      hl('M17.6 19H20.6')
    );
  },
  star: () => {
    const s = star(24, 25.5, 18.5, 8.6);
    return bk(s) + fc(s, K.y) + bevel(24, 25.5, 18.5, 8.6, '#ffbe2a') + hl('M17 18.3H20.6');
  },
  hundred: () => {
    const t = 'M8.5 15.5L13 12V31.5';
    const z1 = E(22.5, 21.8, 4.8, 9.6);
    const z2 = E(35.5, 21.8, 4.8, 9.6);
    const u = 'M7 37.5Q24 34 42 36.5M10 43Q25 40 39.5 42';
    return `<g transform="translate(2.5 0) skewX(-8) translate(3 0)">${
      tbB(t, 4.2) +
      tbB(z1, 4.2) +
      tbB(z2, 4.2) +
      tbB(u, 3.4) +
      tbF(t, 4.2, K.r) +
      tbF(z1, 4.2, K.r) +
      tbF(z2, 4.2, K.r) +
      tbF(u, 3.4, K.r)
    }</g>`;
  },
  link: () => {
    const A = O(17, 24, 10);
    const B = O(31, 24, 10);
    const top = arc(17, 24, 10, -84, -28);
    return (
      tbB(A, 4.6) +
      tbB(B, 4.6) +
      tbF(A, 4.6, K.p) +
      tbF(B, 4.6, K.b) +
      ln(top, 10.6, L, 'butt') +
      ln(top, 4.6, K.p, 'butt') +
      hl(arc(17, 24, 10, 160, 200), 1.6) +
      hl(arc(31, 24, 10, 300, 330), 1.6)
    );
  },
  boss: () => {
    // ボス たいじ：つのの ある ボスが 目を まわしている
    const hL = 'M13 15L8 4L20 10Z';
    const hR = 'M35 15L40 4L28 10Z';
    const face = O(24, 26, 16);
    const x = (cx) => `M${cx - 3.4} 21.6L${cx + 3.4} 28.4M${cx + 3.4} 21.6L${cx - 3.4} 28.4`;
    return (
      bk(hL) +
      bk(hR) +
      bk(face) +
      fc(hL, K.y) +
      fc(hR, K.y) +
      fc(face, K.v) +
      fc(low(24, 26, 16), K.vS) +
      ln(x(17) + x(31), 2.8) +
      ln('M17 35Q20.5 32.5 24 35Q27.5 37.5 31 35', 2.6) +
      hiC(24, 26, 16) +
      bk(spark(41, 38, 3.6)) +
      fc(spark(41, 38, 3.6), K.y)
    );
  },
  // 天気
  sun: () => {
    const rays = Array.from({ length: 8 }, (_, i) => `M${pt(24, 24, 14.5, i * 45)}L${pt(24, 24, 19.5, i * 45)}`).join(
      '',
    );
    return (
      tbB(rays, 4) +
      bk(O(24, 24, 10.5)) +
      tbF(rays, 4, K.o) +
      fc(O(24, 24, 10.5), K.y) +
      fc(low(24, 24, 10.5), K.yS) +
      hiC(24, 24, 10.5)
    );
  },
  sunset: () => {
    const rays = [-150, -120, -90, -60, -30].map((a) => `M${pt(24, 30, 16, a)}L${pt(24, 30, 20.5, a)}`).join('');
    const half = 'M11 30A13 13 0 0 1 37 30Z';
    const sea = RR(4, 30, 40, 11, 3.5);
    return (
      tbB(rays, 3.6) +
      bk(half) +
      bk(sea) +
      tbF(rays, 3.6, K.y) +
      fc(half, K.o) +
      fc('M11 30A13 13 0 0 1 14.5 21.2Q16 27 24 27.5Q32 27 33.5 21.2A13 13 0 0 1 37 30Z', K.oS) +
      fc(sea, K.v) +
      ln('M9.5 35H18M23 35H38.5', 2.4, '#c6b1ff') +
      ln('M14 39H22M27 39H33', 2, K.vS) +
      hl(arc(24, 30, 9.5, 200, 240), 2.2)
    );
  },
  moon: () => {
    const m = 'M28 5.5A19 19 0 1 0 43 31A15 15 0 0 1 28 5.5Z';
    return (
      bk(m) +
      bk(spark(37, 11, 4)) +
      fc(m, '#ffe27a') +
      fc('M7.6 30A19 19 0 0 0 43 31Q30 37 21 34Q13 32 7.6 30Z', '#f2b730') +
      fc(spark(37, 11, 4), K.w) +
      hl('M12 21Q13 15 17.5 11.5')
    );
  },
  wind: () => {
    const w = 'M5 17H27A5.5 5.5 0 1 0 21.5 11.5M5 26H35A5.5 5.5 0 1 1 29.5 31.5M9 35H21';
    return tbB(w, 4.2) + tbF(w, 4.2, K.sky);
  },
  rain: () => {
    const c = canopy(K.b, K.sky);
    const h = 'M24 21V36.5Q24 41.5 19.5 41.5Q15.5 41.5 15.5 37.5';
    return (
      tbB(h, 3) +
      tbB('M24 6V2.8', 3) +
      c.b +
      bk(drop(8.5, 31)) +
      bk(drop(39, 31)) +
      bk(drop(35, 41)) +
      tbF(h, 3, K.v) +
      tbF('M24 6V2.8', 3, K.sv) +
      c.f +
      fc(drop(8.5, 31), K.sky) +
      fc(drop(39, 31), K.sky) +
      fc(drop(35, 41), K.sky)
    );
  },
  storm: () => {
    const parts = [O(15, 24, 7.5), O(24.5, 17.5, 10), O(34, 23, 8), RR(8, 22, 33, 10.5, 5.2)];
    const bolt = 'M25.5 25L18.5 36H24.5L21 45L32.5 30.5H26.5L30 25Z';
    return (
      parts.map(bk).join('') +
      bk(bolt) +
      parts.map((d) => fc(d, K.wS)).join('') +
      fc(RR(8, 26.5, 33, 6, 3), '#93a5c2') +
      hl(arc(24.5, 17.5, 10, 200, 250), 2.2) +
      fc(bolt, K.y)
    );
  },
  // うちゅう（うちゅうコートの 天気）：わの ある 星。わの おくは 星の うしろ、手前は 星の 上
  planet: () => {
    const P = O(24, 24, 12.5);
    const back = 'M4.03 30.49A21 6.5 -18 0 1 43.97 17.51';
    const front = 'M43.97 17.51A21 6.5 -18 0 1 4.03 30.49';
    return (
      bk(P) +
      tbB(back, 3.6) +
      tbB(front, 3.6) +
      bk(spark(40, 7, 4)) +
      tbF(back, 3.6, K.y) +
      fc(P, K.v) +
      fc(low(24, 24, 12.5), K.vS) +
      ln('M13 21Q24 25 35 19', 2.2, '#c6b1ff') +
      tbF(front, 3.6, K.y) +
      fc(spark(40, 7, 4), K.w) +
      hl(arc(24, 24, 9, 200, 250), 2.2)
    );
  },
  // チュートリアル
  shoe: () => {
    const up = 'M7 34V21Q7 16 12 16H17L20 21.5Q25 27 33 27.5Q41.5 28.5 42.5 34Z';
    const sole = RR(4.5, 32.5, 40, 8, 4);
    return (
      bk(up) +
      bk(sole) +
      fc(up, K.r) +
      fc('M33 27.5Q41.5 28.5 42.5 34H31Q31.5 30 33 27.5Z', K.w) +
      fc(sole, K.w) +
      fc('M4.5 37H44.5A4 4 0 0 1 40.5 40.5H8.5A4 4 0 0 1 4.5 37Z', K.wS) +
      ln('M13.5 21.5L18.5 19.5M16 26L21.5 24', 2.4, '#fff') +
      ln(sole, 2) +
      hl('M10.5 30V21.5Q10.5 19.5 12.5 19.5', 2)
    );
  },
  ring: () => tbB(O(24, 24, 14), 7) + tbF(O(24, 24, 14), 7, K.r) + hl(arc(24, 24, 14, 200, 245), 2.2),
  shoot: () => {
    const s = star(31, 16.5, 11.5, 5.2, 5, -80);
    const tr = 'M6 38Q13 27 22.5 22.5M11 44Q19 34 27 28.5M5 29Q11 23.5 19 19.5';
    return (
      tbB(tr, 3.4) +
      bk(s) +
      tbF('M6 38Q13 27 22.5 22.5', 3.4, K.p) +
      tbF('M11 44Q19 34 27 28.5', 3.4, K.sky) +
      tbF('M5 29Q11 23.5 19 19.5', 3.4, K.y) +
      fc(s, K.y) +
      hl(`M${pt(31, 16.5, 7.5, 200)}L${pt(31, 16.5, 7.5, 230)}`, 2)
    );
  },
  // イベント球（ハプニング。js/happenings.js）
  // でかボール：大きな ボールと、くらべる 小さな ボール・ひろがる しるし
  hapBig: () => {
    const B = ballArt(28, 28, 15.5);
    const s = ballArt(8.5, 10, 4.5);
    const m = 'M17 5.5L22 5.5M22 5.5L22 10.5M5 16.5L5 21.5M5 21.5L10 21.5';
    return tbB(m, 2.6) + s.b + B.b + tbF(m, 2.6, K.w) + s.f + B.f;
  },
  // ふわふわ重力：うく ボールと、下の ふわっと した 線・キラッ
  hapFloat: () => {
    const B = ballArt(24, 18, 10.5);
    const f = 'M12 34Q24 30 36 34M16 40.5Q24 37.5 32 40.5';
    return (
      tbB(f, 3.2) +
      B.b +
      bk(spark(40, 8, 4.5)) +
      bk(spark(8, 24, 3.5)) +
      tbF(f, 3.2, K.sky) +
      B.f +
      fc(spark(40, 8, 4.5), K.w) +
      fc(spark(8, 24, 3.5), K.v)
    );
  },
  // ゴールデンタイム：金の 大きな 星と キラキラ
  hapGold: () => {
    const s = star(24, 26, 18, 8);
    return (
      bk(s) +
      bk(spark(40, 7, 5.5)) +
      bk(spark(7, 9, 4)) +
      fc(s, K.gd) +
      bevel(24, 26, 18, 8, K.gdS) +
      fc(star(24, 26, 9, 4), '#fff3b0') +
      fc(spark(40, 7, 5.5), K.y) +
      fc(spark(7, 9, 4), K.w) +
      hl(`M${pt(24, 26, 12, 245)}L${pt(24, 26, 15, 260)}`, 2)
    );
  },
  // かぜグルグル：ぐるっと まわる 風の 矢じるし
  hapSpin: () => {
    const c = 'M24 9.5A14.5 14.5 0 1 1 9.5 24';
    const a = 'M3.5 26.5L9.5 16.5L15.5 26.5Z';
    const w = 'M17 22H28M20 28H31';
    return tbB(c, 4.6) + bk(a) + tbB(w, 3) + tbF(c, 4.6, K.sky) + fc(a, K.sky) + tbF(w, 3, K.w);
  },
  // ぽよんぽよん：はねる 線と ボール・地面
  hapHop: () => {
    const g = 'M4 43.5H44';
    const t = 'M5 41Q10 22 16.5 41Q24 12 31.5 27';
    const B = ballArt(34.5, 16, 8.5);
    return tbB(g, 3) + tbB(t, 3) + B.b + tbF(g, 3, K.sand) + tbF(t, 3, K.p) + B.f;
  },
  // ミラクル新聞（js/newspaper.js）：新聞（赤い 見出し・写真・文字の 線）と うしろの 1まい
  news: () => {
    const p = 'M9.5 7H34.5Q37 7 37 9.5V36Q37 40.5 41 40.5H10Q7 40.5 7 37.5V9.5Q7 7 9.5 7Z';
    const f = 'M37 14H40Q42.5 14 42.5 16.5V37.5Q42.5 40.5 40 40.5H37Z';
    return (
      bk(f) +
      bk(p) +
      fc(f, K.wS) +
      fc(p, K.w) +
      fc(RR(11.5, 11.5, 21, 5, 1.5), K.r) +
      fc(RR(11.5, 20.5, 12.5, 11, 1.5), K.sky) +
      fc('M11.5 31.5V28.5L15.5 25L19 28L21.5 26L24 28.5V31.5Z', K.g) +
      ln('M27.5 22.5H32.5M27.5 26.5H32.5M27.5 30.5H32.5M11.5 35.5H32.5', 2.2, K.svS)
    );
  },
  // しゃしんに ほぞん：下むきの 矢じるしと 受け皿
  save: () => {
    const a = 'M24 6V27M15 18.5L24 27.5L33 18.5';
    const t = 'M8 28V37Q8 41 12 41H36Q40 41 40 37V28';
    return tbB(t, 4) + tbB(a, 4.6) + tbF(t, 4, K.w) + tbF(a, 4.6, K.g);
  },
};
const cache = new Map();
const body = (name) => {
  if (!cache.has(name)) cache.set(name, ICONS[name] ? ICONS[name]() : '');
  return cache.get(name);
};
// HTML 用（.ico：大きさは 文字に あわせる）
export const icon = (name, cls = '') =>
  ICONS[name]
    ? `<svg class="ico${cls ? ` ${cls}` : ''}" viewBox="0 0 48 48" aria-hidden="true">${body(name)}</svg>`
    : '';
// <svg> の 中 用
export const iconAt = (name, x, y, size, cls = '') =>
  `<svg class="${cls}" x="${n1(x)}" y="${n1(y)}" width="${size}" height="${size}" viewBox="0 0 48 48">${body(name)}</svg>`;
// canvas 用（data: の 絵）
export const iconURL = (name, px = 96) =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 48 48">${body(name)}</svg>`)}`;
// index.html の <i data-ic="名前"></i>
export const fillIcons = (root = document) =>
  root.querySelectorAll('[data-ic]').forEach((el) => {
    el.innerHTML = icon(el.dataset.ic);
  });
