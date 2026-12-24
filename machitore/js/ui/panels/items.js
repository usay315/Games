// カプセルのパネル。持ち物から使うものを選ぶ、あふれた時に捨てる、もらった時に見せる
import { ITEMS } from '../../rules/items.js';
import { sheet } from '../dom.js';
import { BACK_ROW, itemButton, waitForChoice } from './common.js';
import { pickDieFace, pickFlightTown, pickPhoneShop, pickPlayer, pickShopToGrow } from './pickers.js';

// カプセルを選び、要るなら使う相手やまちも選ぶ。{ id, … } を返す。やめたら null
export async function itemsPanel(root, game) {
  const { state } = game;
  const player = state.players[state.turn];
  const usable = game.options().items || [];
  const buttons = player.items.map((id, i) =>
    itemButton(ITEMS[id], i, {
      disabled: !usable.includes(id),
      note: ITEMS[id].auto ? 'じどうで {使|つか}う' : '',
    }),
  );
  const list = buttons.join('') || '<p>まだ 何も {持|も}って いない。💊の マスで もらえるよ</p>';
  const count = `<div class="mo"><small>{持|も}てるのは ${game.bagOf(player.i)}こまで</small>${player.items.length}こ</div>`;
  const panel = sheet(
    root,
    `<div class="tHead"><h2>🎒 カプセルの {中身|なかみ}</h2>${count}</div><div class="items">${list}</div>${BACK_ROW}`,
  );
  const id = await waitForChoice(panel, '[data-k]', (button) => player.items[Number(button.dataset.k)]);
  if (!id) return null;
  const choice = await askHowToUse(root, game, id);
  return Object.values(choice).includes(null) ? null : { id, ...choice };
}

// 使う前に選ぶもの。返す項目の名前は、行動（{ type: 'item', … }）と同じ。やめたら、その値が null になる
async function askHowToUse(root, game, id) {
  const { state } = game;
  const me = state.players[state.turn];
  const item = ITEMS[id];
  if (item.value) return { value: await pickDieFace(root) };
  if (item.town) return { node: await pickFlightTown(root, game, game.airTowns(me.i)) };
  if (item.phone) return { shop: await pickPhoneShop(root, game, game.phoneShops(me.i)) };
  if (item.target) {
    const targets = state.players.filter((player) => player.i !== me.i && canTarget(id, me, player));
    return { target: await pickPlayer(root, targets, `${item.icon} だれに {使|つか}う？`) };
  }
  if (item.shop) return { shop: await pickShopToGrow(root, game) };
  return {};
}

function canTarget(id, me, player) {
  if (id === 'peek' || id === 'mirror') return player.items.length > 0; // 相手のカプセルを写すか、交換する
  if (id === 'bell') return player.at !== me.at; // 自分のマスへ呼ぶ
  return true;
}

// 捨てるカプセルが持ち物の何番目かを返す。やめることはできない
export function discardPanel(root, { state }) {
  const buttons = state.players[state.turn].items.map((id, i) => itemButton(ITEMS[id], i));
  const panel = sheet(
    root,
    `<h2 class="ctr">カプセルが いっぱい！ 1つ すてよう</h2><div class="items">${buttons.join('')}</div>`,
  );
  return waitForChoice(panel, '[data-k]', (button) => Number(button.dataset.k));
}

// もらったカプセルを見せる。owner はもらった人の名前で、空なら出さない。閉じるのは出した側
export function capsulePanel(root, id, owner) {
  const { icon, name, text } = ITEMS[id];
  const ownerHTML = owner ? `<small>${owner}が もらった</small>` : '';
  return sheet(
    root,
    `<div class="capPop"><div class="capBall"><i></i><span>${icon}</span></div><h2>${name}</h2><p>${text}</p>${ownerHTML}</div>`,
    { veil: false, cls: 'cp' },
  );
}
