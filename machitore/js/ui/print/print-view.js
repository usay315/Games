// A4の紙を見せて印刷する画面。いまの画面の上に重ねて出し、「もどる」で閉じる
//
// 紙（.paper）の中の長さは、CSS の --mm（1ミリの長さ）で書く。画面では縮めて見せ、印刷では本物の1ミリになる
// 印刷に使う紙は body の直下（#paper）にも置く。印刷のときは CSS がほかの要素を隠す
import { CONFIG } from '../../config.js';
import { $, htmlToElement, ruby } from '../dom.js';
import { handleClicks } from '../screens/screen-base.js';

export const GAME_NAME = `${CONFIG.title}　${CONFIG.sub}`; // 紙のいちばん下に入れる

// ホーム画面から開いたか。iPad では、この開きかただと印刷の画面が出ないことがある
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

const SCREENSHOT_HINT = '{画面|がめん}の {写真|しゃしん}（スクリーンショット）を とって ください。';
const printHint = () =>
  isStandalone()
    ? `この {画面|がめん}から {印刷|いんさつ} できない ときは、${SCREENSHOT_HINT}`
    : `{印刷|いんさつ}の {画面|がめん}が 出ない ときは、${SCREENSHOT_HINT}`;

function printScreenHTML(title, controls) {
  return [
    '<section class="scr solid shi"><div class="topBar"><button class="btn" data-x data-snd="back">◀ もどる</button>',
    `<h1>${title}</h1><button class="btn sun" data-pr>🖨️ {印刷|いんさつ}</button></div>`,
    `${controls}<div class="pBs"></div>`,
    `<p class="sub ctr">A4の <b class="pNum">1</b>まいに 入ります。${printHint()}</p></section>`,
  ].join('');
}

function wrapInBox(paper) {
  const box = document.createElement('div');
  box.className = 'pBox';
  box.append(paper);
  return box;
}

// papersHTML は紙の HTML を返す関数。1枚でも、何枚か続けてもよい
// controls は紙の上に出す選択肢の HTML。選びなおしたら redraw を呼ぶ
export function openPrintView(title, papersHTML, controls = '') {
  const screen = htmlToElement(printScreenHTML(title, controls));

  const redraw = () => {
    const template = document.createElement('template');
    template.innerHTML = ruby(papersHTML());
    const papers = [...template.content.children];
    $('#paper')?.remove();
    const printed = document.createElement('div');
    printed.id = 'paper';
    printed.append(...papers.map((paper) => paper.cloneNode(true)));
    document.body.append(printed);
    $('.pBs', screen).replaceChildren(...papers.map(wrapInBox));
    $('.pNum', screen).textContent = papers.length;
  };
  const close = () => {
    $('#paper')?.remove();
    screen.remove();
  };
  handleClicks(screen, { '[data-x]': close, '[data-pr]': () => print() });
  $('#screen').append(screen);
  redraw();
  return { screen, redraw };
}
