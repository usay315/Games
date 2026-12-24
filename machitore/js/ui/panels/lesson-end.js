// 練習の終わりのパネル。遊び方のまとめと、次に進む先
import { sheet } from '../dom.js';
import { waitForChoice } from './common.js';

const SUMMARY = [
  ['🎲 さいころ', '出た 数だけ すすむ。まちには とちゅうでも おりられる'],
  ['🚩 もくてきち', '一番のりで 大きな ごほうび。{着|つ}いたら つぎの もくてきちが 出る'],
  ['🏪 お店', '買うと、3月に 1年分の もうけが 入る'],
];

// how は練習の終わり方で、'goal' なら目的地に着いた。'again'（もう一度）か 'mode'（本番のマップ選び）を返す
export function lessonEndPanel(root, how) {
  const title = how === 'goal' ? '🎉 もくてきちに {着|つ}いた！' : '👏 ここまで できたら バッチリ！';
  const summary = SUMMARY.map(([name, text]) => `<div><b>${name}</b>${text}</div>`);
  const panel = sheet(
    root,
    [
      `<h2 class="ctr">${title}</h2><div class="how les">${summary.join('')}</div>`,
      '<p class="ctr sub">さいごに「お金 ＋ お店の ねだん」が 一番 多い 人の {勝|か}ち！</p>',
      '<div class="row"><button class="btn" data-r="again">もう いちど</button><button class="btn red big" data-r="mode">🚂 本番へ！</button></div>',
    ].join(''),
    { cls: 'les' },
  );
  return waitForChoice(panel, '[data-r]', (button) => button.dataset.r);
}
