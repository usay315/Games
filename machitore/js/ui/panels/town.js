// まちと店のパネル。店を買う、育てる、売る、カプセル屋で買う、を選ぶ
import { formatMoney } from '../../config.js';
import { ITEMS } from '../../rules/items.js';
import { storyOfShop } from '../../rules/shop-stories.js';
import { addToZukan } from '../../save/zukan.js';
import { ruby, sheet } from '../dom.js';
import { BACK_ROW, itemButton, waitForChoice } from './common.js';
import { findLandmark, landmarkPanel } from './landmark.js';
import { townHTML } from './town-view.js';

// play なら手番のプレイヤーの買い物になり、next() が次の行動を返す。play でなければ、見るだけ
//   first：このまちに初めて来たか（ハンコを出す）
//   quizLv：手番のプレイヤーのクイズの段階。1（低学年）では、元が取れる年数を出さない
//   onClose()：「とじる」が押された時、onWhy(話)：「なぜここ？」の話を開いた時
export function townPanel(
  root,
  game,
  mapData,
  townId,
  { play = false, first = false, quizLv = 2, onClose, onWhy } = {},
) {
  const { state, board } = game;
  const playerIndex = state.turn;
  const landmark = findLandmark(mapData, townId);
  const panel = sheet(root, '', { side: true, veil: false, cls: 'town' });
  let openStory = null; // 「なぜここ？」の話を開いている店の番号。同時に開くのは1つだけ
  let resolveAction = null; // next() の Promise を終わらせる関数。待っていなければ null

  function render() {
    const { scrollTop } = panel.el;
    const view = { game, mapData, town: board.towns[townId], landmark, playerIndex, play, first, quizLv, openStory };
    panel.el.innerHTML = ruby(townHTML(view));
    panel.el.scrollTop = scrollTop;
  }

  // 話を開く。聞いた話は、ずかんに残り、そのプレイヤーのクイズにも出るようになる
  function tellStory(shopIndex) {
    const story = storyOfShop(board, shopIndex);
    if (!story) return;
    openStory = shopIndex;
    if (state.players[playerIndex]?.human) game.hearStory(playerIndex, shopIndex);
    addToZukan('whys', `${mapData.id}:${story.key}`);
    onWhy?.(story);
  }

  function finish(action) {
    const resolve = resolveAction;
    resolveAction = null;
    resolve?.(action);
  }

  async function sellCapsule() {
    const index = await pickCapsuleToSell(root, game.options().store.sell);
    if (index != null) finish({ type: 'sell', index });
  }

  function handleClick(event) {
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    const { dataset } = button;
    if (dataset.why) {
      const shopIndex = Number(dataset.why);
      if (openStory === shopIndex) openStory = null;
      else tellStory(shopIndex);
      render();
    } else if (dataset.buy) {
      const shopIndex = Number(dataset.buy);
      openStory = null;
      if (shopIndex !== board.dream) tellStory(shopIndex);
      finish({ type: 'buy', shop: shopIndex });
    } else if (dataset.sellshop && !dataset.sure) {
      askSureToSell(button);
    } else if (dataset.sellshop) {
      finish({ type: 'sellshop', shop: Number(dataset.sellshop) });
    } else if (dataset.grow) {
      finish({ type: 'grow', shop: Number(dataset.grow) });
    } else if (dataset.cap) {
      finish({ type: 'capsule', id: dataset.cap });
    } else if ('bag' in dataset) {
      finish({ type: 'bag' });
    } else if ('sellp' in dataset) {
      sellCapsule();
    } else if ('lm' in dataset) {
      landmarkPanel(root, game, landmark);
    } else if (dataset.a === 'leave') {
      finish({ type: 'leave' });
    } else if (dataset.a === 'close') {
      panel.close();
      onClose?.();
    }
  }

  panel.el.addEventListener('click', handleClick);
  render();
  return {
    render,
    next() {
      render();
      return new Promise((resolve) => {
        resolveAction = resolve;
      });
    },
    close: panel.close,
    el: panel.el,
  };
}

// 店を売るボタンは、1回目は確かめる文に変わるだけ。2回目で売る
function askSureToSell(button) {
  button.dataset.sure = 1;
  button.classList.add('sure');
  button.innerHTML = `${formatMoney(Number(button.dataset.v))}で 本当に 売る？`;
}

// カプセル屋に売るカプセルを選ぶ。選んだカプセルが持ち物の何番目かを返す。「もどる」なら null
function pickCapsuleToSell(root, capsules) {
  const buttons = capsules.map(({ id, index, price }) =>
    itemButton(ITEMS[id], index, { note: `<b class="okT">${formatMoney(price)}</b>で 売れる` }),
  );
  const panel = sheet(
    root,
    `<h2 class="ctr">💊 どれを 売る？</h2><div class="items">${buttons.join('')}</div>${BACK_ROW}`,
  );
  return waitForChoice(panel, '[data-k]', (button) => Number(button.dataset.k));
}
