// 画面のボタンを自動で押すための、ボタンの名前と関数
// 関数はまちトレ！のページの中で動く。tour-page.mjs と pace.mjs が、ページの中から import する

// 移動先を選ぶ画面で、次のマスへ進む矢印キー。pressFirst の選択肢に混ぜて使う
const ARROW_KEY = 'ArrowRight';

export const BUTTONS = {
  roll: '.act [data-a="roll"]',
  moveTarget: '[data-chip]', // 行けるマスの候補
  nextNode: ARROW_KEY,
  confirmMove: '[data-a="go"]',
  leaveTown: '.sheet.town [data-a="leave"]',
  quizChoice: '.qz .ch',
  quizNext: '[data-n]',
  jankenHand: '[data-h]',
  flight: '[data-fly]',
  item: '.sheet .items [data-k]',
};

const isPressable = (element) => Boolean(element) && !element.disabled && element.offsetParent !== null;

// selectors（BUTTONS の値など）を先頭から順に見て、最初に押せるものを1つだけ押す
export function pressFirst(selectors) {
  for (const selector of selectors) {
    if (selector === ARROW_KEY) {
      if (!document.querySelector('.act.mv')) continue;
      document.dispatchEvent(new KeyboardEvent('keydown', { key: ARROW_KEY }));
      return true;
    }
    const button = document.querySelector(selector);
    if (!isPressable(button)) continue;
    button.click();
    return true;
  }
  return false;
}

// 出ている画面の名前を返す。screens は { 名前: [セレクター] } で、先に書いたものを優先する
export function visibleScreen(screens) {
  const isVisible = (selector) => isPressable(document.querySelector(selector));
  return Object.keys(screens).find((name) => screens[name].some(isVisible)) ?? null;
}
