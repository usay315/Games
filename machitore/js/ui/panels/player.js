// プレイヤーのくわしい説明。お金、なかま、カプセル、店
import { CATEGORY_NAME, CATEGORY_ICON, formatMoney } from '../../config.js';
import { CHARACTERS, PLAYER_COLORS } from '../../characters.js';
import { ITEMS } from '../../rules/items.js';
import { faceImage, nameWithKana, sheet } from '../dom.js';
import { friendPowerText, missionLine } from '../texts.js';
import { CLOSE_ROW, listRow, makeClosable, stars } from './common.js';

export function playerPanel(root, game, playerIndex) {
  const { state, board } = game;
  const player = state.players[playerIndex];
  const shops = game.shopsOf(playerIndex).sort((a, b) => game.income(b) - game.income(a));
  const mission = player.ms
    ? `<p class="msR" style="--c:${PLAYER_COLORS[playerIndex]}"><span>📌 ${missionLine(player.ms, board)}</span></p>`
    : '';
  const bank = player.bank
    ? `<p>🐷 ちょきん <b class="okT">${formatMoney(player.bank)}</b>（けっさんで 2わり ふえる）</p>`
    : '';
  const items = player.items.map((id) => `<span title="">${ITEMS[id].icon}${ITEMS[id].name}</span>`);
  const shopRows = shops.map((i) => shopRow(game, i, playerIndex));
  const panel = sheet(
    root,
    `${headHTML(game, player)}
    ${summaryHTML(game, player, shops)}${mission}
    ${player.human ? '' : favoriteHTML(player)}${friendsHTML(game, player)}${bank}
    <h3>カプセル（${player.items.length}）</h3><p class="bagL">${items.join('') || 'なし'}</p>
    <h3>お店（${shops.length}）</h3><div class="shops two">${shopRows.join('') || '<p>まだ ない</p>'}</div>${CLOSE_ROW}`,
  );
  return makeClosable(panel, { closeOnVeil: false });
}

function headHTML(game, player) {
  const face = faceImage(
    player.char,
    `style="width:3em;height:3em;border-radius:50%;background:#fff;box-shadow:0 0 0 .18em ${PLAYER_COLORS[player.i]}"`,
  );
  return `<div class="tHead">${face}<h2>${player.name}</h2><div class="mo"><small>そうしさん</small>${formatMoney(game.worth(player.i))}</div></div>`;
}

function summaryHTML(game, player, shops) {
  const income = shops.reduce((sum, i) => sum + game.income(i), 0);
  const leaderCount = Object.values(game.leaders()).filter((leader) => leader.p === player.i).length;
  const cells = [
    ['もっている お金', formatMoney(player.money)],
    ['1年の もうけ', formatMoney(income)],
    ['とうちゃく・リーダー', `🚩${player.arrived}　👑${leaderCount}`],
    [
      '{旅|たび}した きょり・スタンプ',
      `${Math.round(player.km).toLocaleString('ja-JP')}km　🗾${Object.keys(player.areas).length}`,
    ],
  ];
  const html = cells.map(([label, value]) => `<div><small>${label}</small><b>${value}</b></div>`);
  return `<div class="facts3">${html.join('')}</div>`;
}

// CPU が買いたがる店の種類
function favoriteHTML(player) {
  const category = CHARACTERS[player.char].like;
  return `<p class="sub">すきな お店：${CATEGORY_ICON[category]} ${CATEGORY_NAME[category]}</p>`;
}

function friendsHTML({ happenings }, player) {
  if (!player.friends.length) return '';
  const friends = player.friends.map((townId) => {
    const friend = happenings.friendOf(townId);
    return `<div><i>${friend.icon}</i><b>${friend.name}</b><small>${friendPowerText(friend.pw)}</small></div>`;
  });
  return `<h3>なかま（${friends.length}）</h3><div class="frL">${friends.join('')}</div>`;
}

function shopRow(game, shopIndex, playerIndex) {
  const { icon, name, town } = game.board.shops[shopIndex];
  const starMark = game.fullTown(town, playerIndex) ? ' 🌟' : '';
  return listRow({
    attributes: `class="shop mine" style="--c:${PLAYER_COLORS[playerIndex]}"`,
    icon,
    name: `${name} ${stars(game.state.shops[shopIndex].l)}`,
    info: `${nameWithKana(game.board.towns[town])}${starMark}　<b>${formatMoney(game.income(shopIndex))}</b>`,
  });
}
