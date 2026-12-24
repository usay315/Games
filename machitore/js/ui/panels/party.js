// 家族で盛り上がる遊びのパネル。じゃんけん、クイズ大会、けっせん、お金をわける
// 〜ResultPanel と duelPanel は見せるだけで、閉じるのは出した側
import { formatMoney } from '../../config.js';
import { PLAYER_COLORS } from '../../characters.js';
import { faceImage, nameWithKana, sheet } from '../dom.js';
import { buttonGrid, pickValue, ringedFace, waitForChoice } from './common.js';
import { pickPlayer } from './pickers.js';

// ---------- じゃんけん ----------
// 手の番号は 0 グー、1 チョキ、2 パー
const HANDS = [
  ['✊', 'グー'],
  ['✌️', 'チョキ'],
  ['✋', 'パー'],
];

// 人のプレイヤーに、1人ずつ手を選んでもらう。{ a, b } を返し、a は playerIndex の手、b は opponentIndex の手。
// CPU の手は入れない（ルールの計算が決める）。tieCount は、あいこになった回数
export async function jankenPanel(root, game, playerIndex, opponentIndex, tieCount = 0) {
  const player = game.state.players[playerIndex];
  const opponent = game.state.players[opponentIndex];
  const title = tieCount ? 'あいこで… もう 1回！' : `${player.name}と ${opponent.name}が 出会った！`;
  const isSharedScreen = player.human && opponent.human;
  const pickHand = (chooser, other) => {
    const warning = isSharedScreen ? `<p class="sub">${other.name}は、見ないでね 🙈</p>` : '';
    const hands = HANDS.map(([icon, name], i) => `<button data-h="${i}"><i>${icon}</i>${name}</button>`);
    const panel = sheet(
      root,
      `<div class="jan"><small>${title}</small><h2>${ringedFace(chooser, '.18em')} ${chooser.name}の 手は？</h2>${warning}<div class="janB">${hands.join('')}</div></div>`,
      { cls: 'janS' },
    );
    return waitForChoice(panel, '[data-h]', (button) => Number(button.dataset.h));
  };

  const hands = {};
  if (player.human) hands.a = await pickHand(player, opponent);
  if (opponent.human) hands.b = await pickHand(opponent, player);
  return hands;
}

// event は janken の出来事。p と q がプレイヤー、a と b が手、win は勝った人で、あいこなら -1。
// end は、あいこが続いて引き分けで終わったことを表す
export function jankenResultPanel(root, { state }, event) {
  const handHTML = (playerIndex, hand) =>
    [
      `<div class="${event.win === playerIndex ? 'win' : ''}" style="--c:${PLAYER_COLORS[playerIndex]}">`,
      `${faceImage(state.players[playerIndex].char)}<i>${HANDS[hand][0]}</i><b>${state.players[playerIndex].name}</b></div>`,
    ].join('');
  let result = 'あいこ！';
  if (event.win >= 0) result = `${state.players[event.win].name}の {勝|か}ち！`;
  else if (event.end) result = 'なかよし{賞|しょう}！';
  return sheet(
    root,
    `<div class="jan"><div class="janV">${handHTML(event.p, event.a)}<span>VS</span>${handHTML(event.q, event.b)}</div><h2>${result}</h2></div>`,
    { veil: false, cls: 'cp janS' },
  );
}

// ---------- クイズ大会 ----------
// rows はプレイヤーごとの結果で、p は番号、ok は正解か、d はもらえるお金。all は全員が正解したか
export function cupResultPanel(root, { state }, { rows, all }) {
  const bonus = all ? '<p class="okT"><b>ぜんいん せいかい！ みんなに おまけ</b></p>' : '';
  const results = rows.map((row, i) =>
    [
      `<div class="${row.ok ? 'ok' : 'ng'}" style="--c:${PLAYER_COLORS[row.p]};--d:${i * 0.2}s">`,
      `${faceImage(state.players[row.p].char)}<i>${row.ok ? '◎' : '△'}</i><small>＋${formatMoney(row.d)}</small></div>`,
    ].join(''),
  );
  return sheet(
    root,
    `<div class="cupP"><h2>🏆 クイズ大会の けっか</h2>${bonus}<div class="cupR">${results.join('')}</div></div>`,
    { veil: false, cls: 'cp evs' },
  );
}

// ---------- けっせん（始めから店を持っている短い対戦） ----------
// rows はプレイヤーごとの、配られた店。shops は店の番号、v はねだんの合計
export function duelPanel(root, { state, board }, { rows }) {
  const players = rows.map((row) => {
    const shops = row.shops.map((i) => {
      const { icon, town } = board.shops[i];
      return `${icon} ${nameWithKana(board.towns[town])}`;
    });
    return `<div style="--c:${PLAYER_COLORS[row.p]}">${faceImage(state.players[row.p].char)}<span>${shops.join('　')}</span><b>${formatMoney(row.v)}</b></div>`;
  });
  return sheet(
    root,
    `<div class="cupP"><h2>⚔️ けっせん！ お店を もって スタート</h2><div class="duelR">${players.join('')}</div></div>`,
    { veil: false, cls: 'cp evs' },
  );
}

// ---------- お金をわける（みんなで遊ぶ時） ----------
const GIVE_RATES = [0.1, 0.25, 0.5];
const MIN_GIFT = 10; // 万円

// 持ち金の割合を100万円の単位に切り下げた額。持ち金が少ない時は、同じ額をまとめる
function giftAmounts(money) {
  const amounts = GIVE_RATES.map((rate) => Math.max(MIN_GIFT, Math.floor((money * rate) / 100) * 100));
  return [...new Set(amounts)].filter((amount) => amount <= money);
}

// 相手と額を選び、行動 { type: 'give', … } を返す。やめたら null
export async function givePanel(root, { state }) {
  const me = state.players[state.turn];
  const others = state.players.filter((player) => player.i !== me.i);
  const target = await pickPlayer(root, others, '🤝 だれに わける？');
  if (target == null) return null;
  const buttons = giftAmounts(me.money).map((amount) => `<button data-v="${amount}">${formatMoney(amount)}</button>`);
  const amount = await pickValue(
    root,
    '🤝 いくら わける？',
    `<p class="ctr sub">いま ${formatMoney(me.money)} もって いる</p>${buttonGrid(buttons)}`,
  );
  return amount ? { type: 'give', target, v: amount } : null;
}
