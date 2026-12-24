// まちのなかま：まちのスターになると仲間になる人物や生きもの。持つ力（pw）は地図のデータで決まる。
// 力の種類：店の種類（farm など。その種類の店のもうけがふえる）、dice、guard、gift、quiz、goal、weather
import { CONFIG } from '../config.js';

const FRIEND = CONFIG.friend;

export function createFriends(context) {
  const { state, mapData, emit } = context;

  // まちにいるなかま。いなければ null
  const friendOf = (town) => (mapData.friends || []).find((friend) => friend.town === town) || null;
  const hasPower = (town, power) => friendOf(town)?.pw === power;
  // プレイヤーのなかまのうち、その力を持つ最初の1人のまち
  const findWithPower = (playerIndex, power) =>
    state.players[playerIndex].friends.find((town) => hasPower(town, power));
  // その力を持つなかまの数
  const countWithPower = (playerIndex, power) =>
    state.players[playerIndex].friends.filter((town) => hasPower(town, power)).length;

  function join(playerIndex, town) {
    const { friends } = state.players[playerIndex];
    if (!friendOf(town) || friends.includes(town)) return;
    friends.push(town);
    emit('friend', { p: playerIndex, town });
  }

  // dice：決まった月ごとに、手番のはじめにさいころを1個ふやす。
  // もう一回チケットで同じ月に手番が2回来ても、助けるのは1回だけ
  function addDice(playerIndex) {
    const player = state.players[playerIndex];
    if (!state.round || state.round % FRIEND.every || player.helped === state.round) return;
    const town = findWithPower(playerIndex, 'dice');
    if (!town) return;
    player.helped = state.round;
    player.fx.dice = (player.fx.dice || 0) + 1;
    emit('help', { p: playerIndex, town, pw: 'dice' });
  }

  // guard：カラッポンのいたずらを防ぎ、しばらく休む。防いだなかまのまちを返す。防げなければ null
  function guardFromPest(playerIndex) {
    const effects = state.players[playerIndex].fx;
    const town = findWithPower(playerIndex, 'guard');
    if (!town || effects.tired) return null;
    effects.tired = FRIEND.guard;
    return town;
  }

  // gift：決算のときにカプセルを渡す
  function giveGifts() {
    for (const { i } of state.players) {
      const town = findWithPower(i, 'gift');
      if (!town) continue;
      emit('help', { p: i, town, pw: 'gift' });
      context.capsules.draw(i, 'friend');
    }
  }

  return { friendOf, countWithPower, join, addDice, guardFromPest, giveGifts };
}
