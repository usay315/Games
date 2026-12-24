// クイズのパネル。問題を出し、選んだ答えを返し、答え合わせを見せる
import { withoutKana } from '../../kana.js';
import { sfx } from '../../sound/effects.js';
import { $, $$, faceImage, landmarkPhotoUrl, ruby, sheet } from '../dom.js';
import { quizMapSVG, shapeSVG } from '../map-svg.js';
import { PEST_INFO } from '../texts.js';

const KIND_TITLE = {
  landmark: 'ランドマークの クイズ',
  shape: '形の クイズ',
  famous: '{名物|めいぶつ}の クイズ',
  capital: 'まちの 名前の クイズ',
  region: 'ばしょの クイズ',
  locate: '地図の クイズ',
  north: '北と 南の クイズ',
  season: 'きせつの クイズ',
  flag: '{国旗|こっき}の クイズ',
  hello: 'あいさつの クイズ',
  why: 'なぜ ここ？ クイズ',
  math: 'お金の 計算',
};

function titleHTML(question, why) {
  if (why === 'pest') return `👛 ${PEST_INFO.name}の いたずらを ふせげ！`;
  if (why === 'cup') return '🏆 クイズ大会';
  return `❓ ${KIND_TITLE[question.kind] || 'クイズ'}`;
}

// 問題の絵。形、国旗、写真、ピンの付いた地図のどれか。文だけの問題では空
function artHTML(question, board, geo) {
  const isWorld = board.id === 'world';
  if (question.shape && geo) return shapeSVG(geo.areas[board.areas[question.shape].geo] || [], isWorld);
  if (question.flag) {
    const url = new URL(`../../../img/flags/${question.flag}.svg`, import.meta.url).href;
    return `<img class="flagImg" src="${url}" alt="${withoutKana('もんだいの {国旗|こっき}')}">`;
  }
  if (question.photo) {
    return `<img class="lmPh" src="${landmarkPhotoUrl(question.photo)}" alt="もんだいの ランドマーク">`;
  }
  if (question.pins && geo) {
    const towns = question.pins.map((townId) => board.towns[townId]);
    return quizMapSVG(geo, towns, isWorld);
  }
  return '';
}

function questionHTML(question, { why, art, corner }) {
  const choices = question.choices.map(
    (choice, i) => `<button class="ch" data-i="${i}" data-snd="none">${choice}</button>`,
  );
  return [
    `<div class="quiz"><div class="top"><b>${titleHTML(question, why)}</b><span>${corner}</span></div>${art}`,
    `<div class="q">${question.text}</div><div class="chs n${choices.length}">${choices.join('')}</div>`,
    '<div class="after"></div></div>',
  ].join('');
}

function answererHTML(character, name) {
  if (!character) return '';
  const style = 'style="width:2em;height:2em;border-radius:50%;vertical-align:middle"';
  return `${faceImage(character, style)} ${name}`;
}

// why は出題のきっかけで、tile（クイズのマス）、pest（いたずらを防ぐ）、cup（クイズ大会）のどれか。
// geo は形と地図の問題に使う県・国の形。右上には、count（何問目か）か、答える人の顔と名前を出す
export function quizPanel(
  root,
  { board },
  question,
  { why = 'tile', geo, char: character, name = '', count = '' } = {},
) {
  const html = questionHTML(question, {
    why,
    art: artHTML(question, board, geo),
    corner: count || answererHTML(character, name),
  });
  const panel = sheet(root, html, { cls: 'qz' });
  const choiceButtons = $$('.ch', panel.el);
  let resolveChoice = null;

  panel.el.addEventListener('click', (event) => {
    const button = event.target.closest('[data-i]');
    if (!button || !resolveChoice) return;
    const resolve = resolveChoice;
    resolveChoice = null;
    for (const choiceButton of choiceButtons) choiceButton.disabled = true;
    resolve(Number(button.dataset.i));
  });

  function markChoices(choice) {
    choiceButtons.forEach((button, i) => {
      if (i === question.answer) button.classList.add('ok');
      else if (i === choice) button.classList.add('ng');
      else button.classList.add('dim');
    });
  }

  return {
    el: panel.el,
    close: panel.close,
    // 選んだ答えの番号を返す
    ask: () =>
      new Promise((resolve) => {
        resolveChoice = resolve;
      }),
    // 答え合わせ。正解でも不正解でも理由を見せ、「つぎへ」が押されるまで待つ。extra は理由の下に足す文
    reveal(choice, isCorrect, extra = '') {
      if (isCorrect) sfx.right();
      else sfx.wrong();
      markChoices(choice);
      const result = isCorrect ? '<b class="okT">◎ せいかい！</b>' : '<b class="ngT">おしい！</b>';
      const extraHTML = extra ? `<br>${extra}` : '';
      const after = $('.after', panel.el);
      after.innerHTML = `<div class="why">${result} ${ruby(question.why)}${extraHTML}</div><div class="row"><button class="btn red" data-n>つぎへ ▶</button></div>`;
      panel.el.scrollTop = panel.el.scrollHeight;
      return new Promise((resolve) => {
        $('[data-n]', after).onclick = resolve;
      });
    },
  };
}
