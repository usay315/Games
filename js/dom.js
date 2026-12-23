// 画面（DOM）を扱う小さな関数

export const $ = (id) => document.getElementById(id);

// 指で操作する端末（タブレットやスマホ）なら true
export const TOUCH = matchMedia('(pointer: coarse)').matches;
