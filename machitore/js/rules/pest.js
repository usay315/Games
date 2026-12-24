// カラッポン：目的地からいちばん遠いプレイヤーにくっつき、手番の終わりにお金やカプセルを食べるおばけ。
// いたずらを防げないと大きく育つ。ほかのプレイヤーとすれちがうと移る
import { CONFIG } from '../config.js';
import { roundToTen } from './context.js';
import { distancesFrom } from './paths.js';
import { nextRandom, pickOne, randomInt } from './random.js';
import { NONE } from './state.js';

const PEST = CONFIG.pest;
// 大きさごとのいたずらの種類。同じものが並ぶ数だけ、選ばれやすい
const MISCHIEF = {
  chibi: ['eat', 'eat', 'nap', 'gift'],
  normal: ['eat', 'eat', 'item', 'slow', 'nap'],
  giga: ['eat', 'eat', 'eat', 'gobble'],
};
// 食べるときに、必ず残しておく持ち金
const MONEY_LEFT = 5;
// 協力する遊びで、ほかのプレイヤーと出会ったカラッポンが眠る手番の数
const COOP_SLEEP = 2;

export function createPest(context) {
  const { state, board, emit, isCoop, raisedByYear, changeMoney } = context;

  // いまの大きさ
  function form() {
    const { age } = state.pest;
    const [normalAge, gigaAge] = PEST.grow;
    if (age < normalAge) return 'chibi';
    return age < gigaAge || state.opts.pest === 'mild' ? 'normal' : 'giga';
  }

  // 食べたお金を、3〜8か所のマスに散らばらせる。だれでも拾える
  function scatterBelly(why) {
    const total = state.pest.belly;
    state.pest.belly = 0;
    if (total < 10) return;
    const count = Math.min(8, Math.max(3, Math.round(total / 300)));
    const spots = context.drops.scatter(count, (spotCount) => Math.max(10, roundToTen(total / spotCount)));
    emit('burst', { why, total, spots });
  }

  // だれかが目的地に着いたので、食べたお金を吐き出し、着いた場所からいちばん遠いプレイヤーに移る
  function moveToFarthest(winnerIndex) {
    if (state.opts.pest === 'off' || state.players.length < 2) return;
    const { pest } = state;
    const { worth } = context.standings;
    if (form() === 'giga') pest.age = 0;
    scatterBelly('goal');
    pest.sleep = 0;
    pest.guard = 0;
    const distance = distancesFrom(board, state.goal);
    const [farthest] = state.players
      .filter((player) => player.i !== winnerIndex)
      .sort((a, b) => distance[b.at] - distance[a.at] || worth(b.i) - worth(a.i));
    pest.on = farthest.i;
    pest.from = NONE;
    emit('pest', { p: farthest.i, why: 'far', form: form() });
  }

  // from が、to のいるマスを通った。カラッポンに変化があれば true。
  // 協力する遊びでは、移らずに、力を合わせて眠らせる
  function touch(from, to) {
    const { pest } = state;
    if (pest.on !== from || to === from) return false;
    if (isCoop) {
      if (pest.sleep > 0) return false;
      pest.sleep = COOP_SLEEP;
      emit('chase', { p: from, with: to });
      return true;
    }
    if (pest.guard > 0 && pest.from === to) return false;
    pest.on = to;
    pest.from = from;
    pest.guard = PEST.guard * state.players.length;
    emit('touch', { from, to, form: form() });
    return true;
  }

  // おひっこしほうきで、target に移す
  function sendTo(playerIndex, target) {
    const { pest } = state;
    pest.on = target;
    pest.from = playerIndex;
    pest.guard = PEST.guard * state.players.length;
    emit('touch', { from: playerIndex, to: target, form: form(), by: 'bye' });
  }

  // 持っているカプセルを1つ、無作為に取り上げる
  function takeRandomItem(player) {
    const index = randomInt(state, 0, player.items.length - 1);
    return player.items.splice(index, 1)[0];
  }

  // お金を食べる。持ち金より多くは食べないので、店を買っておけば守れる
  function eatMoney(playerIndex, act, baseAmount) {
    const player = state.players[playerIndex];
    const size = form();
    const appetite = Math.max(0, player.money) * PEST.eat[size] + baseAmount;
    const wanted = Math.max(10, roundToTen(appetite * (0.7 + nextRandom(state) * 0.6)));
    const eaten = Math.min(Math.max(0, roundToTen(player.money - MONEY_LEFT)), wanted);
    if (eaten < 10) {
      emit('mischief', { p: playerIndex, act: 'empty', form: size });
      return;
    }
    if (act === 'gobble') {
      emit('mischief', { p: playerIndex, act, form: size, d: eaten, item: takeRandomItem(player) });
    } else {
      emit('mischief', { p: playerIndex, act, form: size, d: eaten });
    }
    state.pest.belly += eaten;
    changeMoney(playerIndex, -eaten, 'pest');
  }

  // いたずらを1つする
  function doMischief(playerIndex) {
    const player = state.players[playerIndex];
    const size = form();
    const baseAmount = raisedByYear(PEST.base[size], PEST.perYear);
    let act = pickOne(state, MISCHIEF[size]);
    if ((act === 'item' || act === 'gobble') && !player.items.length) act = 'eat';
    switch (act) {
      case 'item':
        emit('mischief', { p: playerIndex, act, form: size, item: takeRandomItem(player) });
        break;
      case 'slow':
        player.fx.slow = Math.max(player.fx.slow || 0, 1);
        emit('mischief', { p: playerIndex, act, form: size });
        break;
      case 'nap':
        emit('mischief', { p: playerIndex, act, form: size });
        break;
      case 'gift':
        emit('mischief', { p: playerIndex, act, form: size });
        changeMoney(playerIndex, roundToTen(baseAmount), 'pestGift');
        break;
      default:
        eatMoney(playerIndex, act, baseAmount);
    }
  }

  // いたずらを防いだものの種類。防げなければ null。クイズ、なかま、おまもりの順に使う
  function findShield(playerIndex, isQuizCorrect) {
    if (isQuizCorrect) return { by: 'quiz' };
    const town = context.friends.guardFromPest(playerIndex);
    if (town) return { by: 'friend', town };
    const { items } = state.players[playerIndex];
    const charm = items.indexOf('charm');
    if (charm < 0) return null;
    items.splice(charm, 1);
    return { by: 'charm' };
  }

  // 1段階育つ。いちばん大きい姿でしばらくたつと、疲れて小さく戻る
  function growUp(playerIndex) {
    const before = form();
    state.pest.age++;
    const after = form();
    if (before !== after) emit('evolve', { p: playerIndex, form: after });
    if (before === 'giga' && state.pest.age >= PEST.grow[1] + PEST.gigaTurns) {
      state.pest.age = 0;
      emit('evolve', { p: playerIndex, form: 'chibi', tired: true });
      scatterBelly('tired');
    }
  }

  // 手番の終わりのクイズに答えたあとのいたずら
  function actAfterQuiz(playerIndex, isQuizCorrect) {
    const shield = findShield(playerIndex, isQuizCorrect);
    if (shield) {
      emit('shield', { p: playerIndex, ...shield, form: form() });
      return;
    }
    doMischief(playerIndex);
    growUp(playerIndex);
  }

  // 眠っていれば残りの手番を1減らして true
  function sleepThrough(playerIndex) {
    if (state.pest.sleep <= 0) return false;
    state.pest.sleep--;
    emit('mischief', { p: playerIndex, act: 'sleep', form: form() });
    return true;
  }

  // あわあわせっけんで、小さい姿に戻す
  function wash(playerIndex) {
    state.pest.age = 0;
    emit('evolve', { p: playerIndex, form: 'chibi', soap: true });
  }

  return { form, moveToFarthest, touch, sendTo, actAfterQuiz, sleepThrough, wash };
}
