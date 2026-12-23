// どこからでも使う小さな関数。three.js にも画面にも依存しない（Node のテストからも読む）

export const TAU = Math.PI * 2;

export const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
export const clamp01 = (v) => clamp(v, 0, 1);
export const lerp = (a, b, t) => a + (b - a) * t;

// 0→1 を、両端がなめらかになるように変える。smoothstep は x が e0→e1 のとき 0→1
export const ease = (t) => t * t * (3 - 2 * t);
export const smoothstep = (e0, e1, x) => ease(clamp01((x - e0) / (e1 - e0)));

export const rand = (min, max) => min + Math.random() * (max - min);
// 平均 0・範囲 -1〜1 の、まん中に寄った乱数
export const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
export const pick = (list, rng = Math.random) => list[Math.min(list.length - 1, Math.floor(rng() * list.length))];

// 0xrrggbb → '#rrggbb'（文字列はそのまま返す）
export const cssColor = (c) => (typeof c === 'string' ? c : `#${c.toString(16).padStart(6, '0')}`);

const HTML_CHARS = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
export const escapeHtml = (text) => String(text).replace(/[&<>"]/g, (c) => HTML_CHARS[c]);
