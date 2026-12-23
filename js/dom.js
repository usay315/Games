// 画面（DOM）の小さな道具

export const $ = (id) => document.getElementById(id);

// 指で操作する端末か（タブレット・スマホ）
export const TOUCH = matchMedia('(pointer: coarse)').matches;
