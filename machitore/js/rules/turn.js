// 手番の流れ：止まったあとの後片付け → 手番の終わり → 次のプレイヤー。全員が終わると次の月へ進む（month.js）
import { countDown } from './state.js';

// 手番が終わるたびに、残りが1へる効果
const EFFECTS_PER_TURN = ['cat', 'pass', 'tired', 'nori'];

export function createTurn(context) {
  const { state, emit } = context;

  // 止まったマスの処理が済んだので、手番を終える。
  // その前に、カプセルを持ちすぎていれば捨てる場面へ、カラッポンがくっついていればクイズへ進む
  function finish(playerIndex) {
    if (state.players[playerIndex].items.length > context.party.bagOf(playerIndex)) {
      state.phase = 'discard';
      return;
    }
    state.pend = null;
    if (state.pest.on === playerIndex && !context.pest.sleepThrough(playerIndex)) {
      context.quizTurn.ask(playerIndex, 'pest');
      return;
    }
    passToNext();
  }

  // 次のプレイヤーの手番にする
  function passToNext() {
    const effects = state.players[state.turn].fx;
    if (effects.again) {
      delete effects.again;
      state.pend = null;
      emit('again', { p: state.turn });
      begin();
      return;
    }
    for (const key of EFFECTS_PER_TURN) countDown(effects, key);
    if (state.pest.guard > 0) state.pest.guard--;
    state.pend = null;
    state.turn++;
    if (state.turn >= state.players.length) {
      state.turn = 0;
      context.month.end();
      if (state.phase === 'over' || state.phase === 'cup') return;
    }
    begin();
  }

  function begin() {
    state.phase = 'roll';
    state.pend = null;
    emit('turn', { p: state.turn });
    context.friends.addDice(state.turn);
    context.party.setRockTown(state.turn);
    context.trip.renewMission(state.turn);
  }

  return { finish, passToNext, begin };
}
