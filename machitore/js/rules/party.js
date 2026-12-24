// 家族で盛り上がるための遊び：じゃんけん、クイズ大会、ノリノリ、ふしぎな石、大きなバッグ、けっせん。
// 負けてもお金は減らさず、下の順位のプレイヤーほど得をするように作る
import { CONFIG } from '../config.js';
import { distancesFrom } from './board.js';
import { roundToTen } from './context.js';
import { createQuiz } from './quiz.js';
import { pickOne, randomInt, shuffle } from './random.js';
import { NONE, rememberQuiz } from './state.js';

const { janken: JANKEN, cup: CUP, nori: NORI, rock: ROCK, duel: DUEL, bag: BAG_SIZES } = CONFIG.party;
const CUP_MONTH = 12;
// 間違えたときの賞金の、年ごとの増え方（万円）
const CUP_WRONG_PER_YEAR = 50;
// 大きなバッグの値段の、年ごとの増え方（1年目の値段に対する割合）
const BAG_PRICE_GROWTH = 0.3;
// けっせんで初めに配る店の、値段の範囲（万円）
const DUEL_SHOP_LOWEST = 200;
const DUEL_SHOP_HIGHEST = 1800;

// じゃんけんの勝敗。手は 0 グー、1 チョキ、2 パー。1 なら a の勝ち、-1 なら b の勝ち、0 ならあいこ
export const jankenWinner = (a, b) => [0, -1, 1][(a - b + 3) % 3];

export function createParty(context) {
  const { state, board, emit, yearsPassed, roundedForYear, changeMoney, isFeatureOpen } = context;
  const { players } = state;
  const isEnabled = () => state.opts.party !== false;

  // ---------- じゃんけん ----------

  // 同じマスにいて、最近じゃんけんをしていないプレイヤーを1人選ぶ。いなければ NONE
  function findJankenOpponent(playerIndex) {
    if (!isEnabled() || !isFeatureOpen('janken') || !state.round) return NONE;
    const pairKey = (opponent) => [playerIndex, opponent].sort().join('');
    const monthsSinceLast = (opponent) => state.round - (state.jan[pairKey(opponent)] ?? -Infinity);
    const candidates = players.filter(
      ({ i, at }) => i !== playerIndex && at === players[playerIndex].at && monthsSinceLast(i) >= JANKEN.every,
    );
    if (!candidates.length) return NONE;
    const opponent = pickOne(state, candidates).i;
    state.jan[pairKey(opponent)] = state.round;
    return opponent;
  }

  // 出した手。画面で選んでいなければ（CPU など）無作為に決める
  const handOrRandom = (hand) => (hand >= 0 && hand <= 2 ? Math.floor(hand) : randomInt(state, 0, 2));

  function payJanken(playerIndex, opponent, winner) {
    if (winner === NONE) {
      for (const i of [playerIndex, opponent]) changeMoney(i, roundedForYear(JANKEN.tie, JANKEN.tieYear), 'jan');
      return;
    }
    const loser = winner === playerIndex ? opponent : playerIndex;
    players[winner].n.jan++;
    changeMoney(winner, roundedForYear(JANKEN.win, JANKEN.winYear), 'jan');
    changeMoney(loser, roundedForYear(JANKEN.lose, JANKEN.loseYear), 'jan');
  }

  // 1回分の勝負。決着したら true。あいこならもう一度出し、決まった回数あいこが続いたら引き分けで終わる
  function playJanken({ a, b }) {
    const playerIndex = state.turn;
    const { q: opponent } = state.pend;
    const hand = handOrRandom(a);
    const opponentHand = handOrRandom(b);
    const result = jankenWinner(hand, opponentHand);
    state.pend.n = (state.pend.n || 0) + 1;
    const count = state.pend.n;
    let winner = NONE;
    if (result > 0) winner = playerIndex;
    if (result < 0) winner = opponent;
    const isOver = winner !== NONE || count >= JANKEN.ties;
    emit('janken', { p: playerIndex, q: opponent, a: hand, b: opponentHand, win: winner, n: count, end: isOver });
    if (isOver) payJanken(playerIndex, opponent, winner);
    return isOver;
  }

  // ---------- 12月のクイズ大会 ----------
  // 全員が1問ずつ答える。全員が正解すると、みんなの賞金が増える

  function openCup() {
    if (!isEnabled() || state.month !== CUP_MONTH) return;
    state.cup = { ok: [] };
    emit('cup', { act: 'open', year: state.year });
    askCup(0);
  }

  function askCup(playerIndex) {
    const quiz = createQuiz(board, state, players[playerIndex]);
    rememberQuiz(state, quiz);
    state.pend = { q: quiz, who: playerIndex };
    state.phase = 'cup';
  }

  function closeCup() {
    const { ok: results } = state.cup;
    const isAllCorrect = players.length > 1 && results.every(Boolean);
    const bonus = isAllCorrect ? roundedForYear(CUP.all, CUP.allYear) : 0;
    const rows = results.map((isCorrect, i) => {
      const prize = isCorrect
        ? roundedForYear(CUP.right, CUP.rightYear)
        : roundedForYear(CUP.wrong, CUP_WRONG_PER_YEAR);
      return { p: i, ok: isCorrect, d: prize + bonus };
    });
    state.cup = null;
    state.pend = null;
    emit('cup', { act: 'end', rows, all: isAllCorrect });
    for (const row of rows) changeMoney(row.p, row.d, 'cup');
  }

  // クイズ大会の答え。全員が答え終わったら true
  function answerCup({ choice }) {
    const { q: quiz, who: playerIndex } = state.pend;
    const isCorrect = choice === quiz.answer;
    if (isCorrect) players[playerIndex].quizOk++;
    else players[playerIndex].quizNg++;
    state.cup.ok.push(isCorrect);
    emit('cup', { act: 'answer', p: playerIndex, ok: isCorrect, choice, q: quiz });
    if (playerIndex + 1 < players.length) {
      askCup(playerIndex + 1);
      return false;
    }
    closeCup();
    return true;
  }

  // ---------- ノリノリ ----------

  // 最下位のプレイヤーが1位から大きく離されていたら、しばらくさいころの合計を増やし、赤のマスのお金を減らさない
  function startNori() {
    if (players.length < 2 || !isFeatureOpen('nori')) return;
    const ranking = context.standings.ranking();
    const first = ranking[0];
    const last = ranking.at(-1);
    const effects = players[last.p].fx;
    if (first.worth <= 0 || last.worth > first.worth * NORI.gap || effects.nori) return;
    // 手番の終わりに1減るので、手番のプレイヤーは1つ多くする
    effects.nori = NORI.months + (last.p === state.turn ? 1 : 0);
    emit('nori', { p: last.p });
  }

  // さいころの合計に足す数。ノリノリで増え、ふしぎな石を持っていると減る
  function diceBonus(playerIndex) {
    const { fx: effects, items } = players[playerIndex];
    return (effects.nori ? NORI.plus : 0) - (items.includes('rock') ? ROCK.dice : 0);
  }

  // ---------- ふしぎな石 ----------
  // 持っているとさいころが1減る。調べてくれるまちまで運ぶと、賞金がもらえる

  // 手番のはじめ：石を手に入れたばかりなら、運ぶ先のまちを決める
  function setRockTown(playerIndex) {
    const player = players[playerIndex];
    if (!player.items.includes('rock')) {
      player.rock = null;
      return;
    }
    if (player.rock && board.towns[player.rock]) return;
    const distance = distancesFrom(board, player.at);
    const stepsTo = (town) => distance[board.towns[town].node];
    const inRange = board.townIds.filter((town) => stepsTo(town) >= ROCK.from && stepsTo(town) <= ROCK.to);
    const others = board.townIds.filter((town) => stepsTo(town) > 0);
    player.rock = pickOne(state, inRange.length ? inRange : others);
    emit('rock', { p: playerIndex, town: player.rock });
  }

  function deliverRock(playerIndex, town) {
    const player = players[playerIndex];
    const index = player.items.indexOf('rock');
    if (index < 0 || player.rock !== town) return;
    player.items.splice(index, 1);
    player.rock = null;
    player.n.rock++;
    emit('treasure', { p: playerIndex, town });
    changeMoney(playerIndex, roundedForYear(ROCK.prize, ROCK.perYear), 'rock');
  }

  // ---------- 大きなバッグ（カプセル屋で売る） ----------

  // 持てるカプセルの数
  const bagOf = (playerIndex) => players[playerIndex].bag || CONFIG.bag;

  // 次に買える大きさと値段。いちばん大きいバッグなら null
  function nextBag(playerIndex) {
    const next = BAG_SIZES.find(([size]) => size > bagOf(playerIndex));
    if (!next) return null;
    const [size, price] = next;
    return { size, price: roundToTen(price * (1 + BAG_PRICE_GROWTH * yearsPassed())) };
  }

  function buyBag(playerIndex) {
    const player = players[playerIndex];
    const bag = nextBag(playerIndex);
    if (!state.pend.stock || !bag || player.money < bag.price) throw new Error('買えない バッグ');
    player.bag = bag.size;
    emit('bag', { p: playerIndex, size: bag.size, price: bag.price });
    changeMoney(playerIndex, -bag.price, 'store');
  }

  // ---------- けっせん ----------

  // 店を持って始まる1年の対戦。全員の店の値段の合計が近くなるように、1つずつ順に配る
  function dealDuelShops() {
    const pool = shuffle(
      state,
      board.shops
        .filter(({ cat, price }) => cat !== 'dream' && price >= DUEL_SHOP_LOWEST && price <= DUEL_SHOP_HIGHEST)
        .map((shop) => shop.i),
    );
    const usedTowns = new Set(); // 1つのまちからは、1つの店だけを配る
    const rows = players.map((player) => ({ p: player.i, shops: [], v: 0 }));
    for (let dealt = 0; dealt < DUEL.shops; dealt++) {
      for (const row of rows) {
        // 残りの店で割った、1つあたりの値段の目標
        const targetPrice = (DUEL.value - row.v) / (DUEL.shops - dealt);
        const gap = (shopIndex) => Math.abs(board.shops[shopIndex].price - targetPrice);
        const candidates = pool
          .filter((shopIndex) => context.shops.isForSale(shopIndex) && !usedTowns.has(board.shops[shopIndex].town))
          .sort((a, b) => gap(a) - gap(b))
          .slice(0, 4);
        if (!candidates.length) continue;
        const shopIndex = pickOne(state, candidates);
        usedTowns.add(board.shops[shopIndex].town);
        state.shops[shopIndex] = { o: row.p, l: 1 };
        row.shops.push(shopIndex);
        row.v += board.shops[shopIndex].price;
      }
    }
    emit('duel', { rows });
    for (const player of players) player.history = [context.standings.worth(player.i)];
  }

  return {
    findJankenOpponent,
    playJanken,
    openCup,
    answerCup,
    startNori,
    diceBonus,
    setRockTown,
    deliverRock,
    bagOf,
    nextBag,
    buyBag,
    dealDuelShops,
  };
}
