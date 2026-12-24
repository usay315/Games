// 画面のボタンを自動で押す関数。まちトレ！のページの中で動く
// tour-page.mjs と pace.mjs が、ページの中から import する

// 移動先を選ぶ画面で、次のマスへ進む矢印キー。pressFirst の選択肢に混ぜて使う
const ARROW_KEY = 'ArrowRight';

const isPressable = (element) => Boolean(element) && !element.disabled && element.offsetParent !== null;

// steps（セレクターか ARROW_KEY）を先頭から順に見て、最初に押せるものを1つだけ押す
export function pressFirst(steps) {
  for (const step of steps) {
    if (step === ARROW_KEY) {
      if (!document.querySelector('.act.mv')) continue;
      document.dispatchEvent(new KeyboardEvent('keydown', { key: ARROW_KEY }));
      return true;
    }
    const button = document.querySelector(step);
    if (!isPressable(button)) continue;
    button.click();
    return true;
  }
  return false;
}

// 出ている画面の名前を返す。screens は [名前, …セレクター] の配列で、先にあるものを優先する
export function visibleScreen(screens) {
  const found = screens.find(([, ...selectors]) =>
    selectors.some((selector) => isPressable(document.querySelector(selector))),
  );
  return found?.[0] ?? null;
}
