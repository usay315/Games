// どこからでも使う小さな関数。three.js にも画面にも依存しないので、Node のテストからも読める

export const TAU = Math.PI * 2;

export const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
export const clamp01 = (v) => clamp(v, 0, 1);
export const lerp = (a, b, t) => a + (b - a) * t;

// 0〜1 の値を、両端の変化がなめらかになるように変換する。smoothstep は x が e0 から e1 へ動くと 0 から 1 になる
export const ease = (t) => t * t * (3 - 2 * t);
export const smoothstep = (e0, e1, x) => ease(clamp01((x - e0) / (e1 - e0)));

export const rand = (min, max) => min + Math.random() * (max - min);
// 平均 0、範囲 -1〜1 の、中央に寄った乱数
export const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
// リストから1つ選ぶ。種つきの乱数を rng に渡すと、選ばれるものを再現できる
export const pick = (list, rng = Math.random) => list[Math.min(list.length - 1, Math.floor(rng() * list.length))];

// JSON にできる値だけのオブジェクトを、丸ごと複製する
export const clone = (o) => JSON.parse(JSON.stringify(o));
// b の値を a に上書きする。中のオブジェクトも1段ずつ混ぜ、配列は丸ごと入れかえる。a を直接変えて返す
export const mergeDeep = (a, b) => {
  for (const k in b) {
    a[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) ? mergeDeep(a[k] || {}, b[k]) : b[k];
  }
  return a;
};

// 0xrrggbb を '#rrggbb' に変換する。文字列はそのまま返す
export const cssColor = (c) => (typeof c === 'string' ? c : `#${c.toString(16).padStart(6, '0')}`);

const HTML_CHARS = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
export const escapeHtml = (text) => String(text).replace(/[&<>"]/g, (c) => HTML_CHARS[c]);
