// タイトルのロゴと、ホーム画面のアイコンの SVG を作る
//
// 題名は CONFIG.ui の title、titleEn、short。変えると、ロゴとアイコンの両方が変わる。
// 文字は Dela Gothic One（assets/fonts/display.woff2）。ゲームで使う文字だけを入れてあるので、
// 題名に新しい字を使うときは tools/pipeline でフォントを作り直す。
// アイコンの PNG は、tools/pipeline がこの SVG をブラウザで撮って作る。
const FONT = "'Dela Gothic One', 'Hiragino Sans', sans-serif";
const INK = '#14213a';

// 題名を「！」のあとで2行に分ける。「！」が途中になければ1行のまま
export function splitTitle(title) {
  const i = title.indexOf('！');
  return i > 0 && i < title.length - 1 ? [title.slice(0, i + 1), title.slice(i + 1)] : [title, ''];
}

// テニスボール。id は defs() のグラデーションの名前の前半
function ball(cx, cy, r, id) {
  return `
  <g>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id}b)" stroke="${INK}" stroke-width="${r * 0.1}"/>
    <path d="M${cx - r * 0.95} ${cy - r * 0.3} Q${cx - r * 0.1} ${cy - r * 0.05} ${cx - r * 0.3} ${cy + r * 0.95}" fill="none" stroke="#fff" stroke-width="${r * 0.11}" stroke-linecap="round"/>
    <path d="M${cx + r * 0.3} ${cy - r * 0.95} Q${cx + r * 0.1} ${cy + r * 0.05} ${cx + r * 0.95} ${cy + r * 0.3}" fill="none" stroke="#fff" stroke-width="${r * 0.11}" stroke-linecap="round"/>
    <ellipse cx="${cx - r * 0.35}" cy="${cy - r * 0.45}" rx="${r * 0.28}" ry="${r * 0.16}" transform="rotate(-35 ${cx - r * 0.35} ${cy - r * 0.45})" fill="#fff" opacity=".55"/>
  </g>`;
}
// いなずま
const bolt = (
  x,
  y,
  s,
) => `<path d="M${x} ${y} l${s * 0.55} ${-s * 0.05} l${-s * 0.2} ${s * 0.42} l${s * 0.5} ${-s * 0.06} l${-s * 0.95} ${s * 0.7} l${s * 0.28} ${-s * 0.5} l${-s * 0.45} ${s * 0.05} z"
  fill="#ff4f9a" stroke="${INK}" stroke-width="${s * 0.06}" stroke-linejoin="round"/>`;

// 影、縁取りした文字、光沢の順に重ねた文字。textLength で幅を width に合わせる
function word(text, x, y, size, width, fill, id, stroke = 0.16) {
  const common = `x="${x}" y="${y}" font-family="${FONT}" font-size="${size}" text-anchor="middle" textLength="${width}" lengthAdjust="spacingAndGlyphs"`;
  return `
  <text ${common} fill="${INK}" stroke="${INK}" stroke-width="${size * stroke}" stroke-linejoin="round" transform="translate(0 ${size * 0.07})">${text}</text>
  <text ${common} fill="${fill}" stroke="${INK}" stroke-width="${size * stroke}" stroke-linejoin="round" paint-order="stroke fill">${text}</text>
  <text ${common} fill="url(#${id}s)" opacity=".7">${text}</text>`;
}

// 1文字ずつ <g class="lgc" data-k="番号"> に分けた文字。つつくと音が鳴る仕組み（js/uifx.js）が、この番号で音を選ぶ。
// 透明な四角を敷くのは、文字のすき間でもタップに反応させるため。k0 は先頭の文字の番号。
// 全角の文字は幅がそろっているので、1行で書いたときと見た目は変わらない
function letters(text, x, y, size, width, fill, id, k0) {
  const cs = [...text];
  const cw = width / cs.length;
  return cs
    .map((c, i) => {
      const cx = x - width / 2 + cw * (i + 0.5);
      return `<g class="lgc" data-k="${k0 + i}"><rect x="${cx - cw / 2}" y="${y - size * 0.9}" width="${cw}" height="${size * 1.1}" fill="#000" fill-opacity="0"/>${word(c, cx, y, size, cw, fill, id)}</g>`;
    })
    .join('');
}

function defs(id) {
  return `<defs>
    <linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff7b8"/><stop offset=".45" stop-color="#ffd23f"/><stop offset="1" stop-color="#ff9a1f"/></linearGradient>
    <linearGradient id="${id}p" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffc08a"/><stop offset=".5" stop-color="#ff6a3d"/><stop offset="1" stop-color="#ff3d8a"/></linearGradient>
    <linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".38" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <radialGradient id="${id}b" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#f4ff9a"/><stop offset=".6" stop-color="#c8e81e"/><stop offset="1" stop-color="#8fb000"/></radialGradient>
    <linearGradient id="${id}bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#25306b"/><stop offset=".6" stop-color="#3b1f6e"/><stop offset="1" stop-color="#6a1f63"/></linearGradient>
  </defs>`;
}

// mode は 'title'（横長のロゴ）か 'icon'（正方形のアイコン）。
// parts を true にすると、ロゴの文字を1つずつの部品に分ける。
// id は、同じページに2つ置くときに、グラデーションの名前が重ならないように変える
export function logoSVG({ title, titleEn = '', short = '', mode = 'title', id = 'lg', parts = false }) {
  if (mode === 'icon') {
    // 短い名前を「ー」のあとで2行に分ける（「フィーバー」「カップ」）。角は端末が丸くするので、四角のままにする
    const s = short || title;
    const k = s.lastIndexOf('ー');
    const [a, b] = k > 0 && k < s.length - 1 ? [s.slice(0, k + 1), s.slice(k + 1)] : splitTitle(s);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">${defs(id)}
  <rect width="512" height="512" fill="url(#${id}bg)"/>
  <g opacity=".22" stroke="#ff4f9a" stroke-width="10">${[0, 1, 2, 3, 4].map((k) => `<line x1="${-40 + k * 130}" y1="560" x2="${160 + k * 130}" y2="-40"/>`).join('')}</g>
  ${bolt(330, 40, 150)}
  ${ball(150, 150, 92, id)}
  <g transform="skewX(-8) translate(36 0)">
    ${word(a, 256, b ? 345 : 380, 118, 430, `url(#${id}g)`, id)}
    ${b ? word(b, 256, 470, 108, 300, `url(#${id}p)`, id) : ''}
  </g>
</svg>`;
  }
  const [l1, l2] = splitTitle(title);
  const line = (t, x, y, size, width, fill, k0) =>
    parts ? letters(t, x, y, size, width, fill, id, k0) : word(t, x, y, size, width, fill, id);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 560" role="img" aria-label="${title}">${defs(id)}
  <g transform="rotate(-4 500 280)">
    ${bolt(70, 250, 190)}
    ${ball(150, 175, 105, id)}
    <g transform="skewX(-10) translate(60 0)">
      ${line(l1, 600, l2 ? 235 : 330, 200, l2 ? 690 : 820, `url(#${id}g)`, 0)}
      ${l2 ? line(l2, 560, 420, 160, 800, `url(#${id}p)`, [...l1].length) : ''}
    </g>
    ${
      titleEn
        ? `<g transform="translate(560 ${l2 ? 500 : 440})">
      <rect x="-250" y="-40" width="500" height="64" rx="32" fill="${INK}" stroke="#ff4f9a" stroke-width="6"/>
      <text x="0" y="8" font-family="${FONT}" font-size="40" text-anchor="middle" fill="#fff" letter-spacing="10">${titleEn}</text>
    </g>`
        : ''
    }
  </g>
</svg>`;
}
