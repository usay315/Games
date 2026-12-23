// お金の計算のクイズ。元が取れる年数、残りのお金、大きい数
import { formatMoney } from '../config.js';
import { pickOne, randomInt, shuffle } from './random.js';
import { choiceCount, createQuestion } from './quiz-question.js';

// 買った店の元が、何年で取れるか
function askPayback(board, state, level) {
  const years = level > 1 ? pickOne(state, [3, 4, 5, 6, 8]) : randomInt(state, 2, 5);
  const income = level > 1 ? pickOne(state, [150, 250, 400, 600, 1200, 2500]) : randomInt(state, 2, 9) * 10;
  const price = income * years;
  const wrongYears = [years - 1, years + 1, years + 2, years * 2].filter((y) => y > 0 && y !== years);
  return createQuestion(state, level, {
    kind: 'math',
    key: `payback:${income}:${years}`,
    text: `${formatMoney(price)}の お店を 買うと、毎年 ${formatMoney(income)} もうかる。何年で 元が とれる？`,
    right: `${years}年`,
    wrongs: wrongYears.map((y) => `${y}年`),
    why: `${income} × ${years} ＝ ${price} だから ${years}年`,
  });
}

// 店を買ったあとの、残りのお金
function askRest(board, state, level) {
  const unit = level > 1 ? 50 : 100;
  const hundreds = randomInt(state, 5, 9) * 100;
  const thousands = level > 1 ? randomInt(state, 1, 9) * 1000 : 0;
  const money = hundreds + thousands;
  const price = unit * randomInt(state, 1, Math.min(20, Math.floor((money - unit) / unit)));
  const rest = money - price;
  return createQuestion(state, level, {
    kind: 'math',
    key: `rest:${money}:${price}`,
    text: `${formatMoney(money)} もっていて、${formatMoney(price)}の お店を 買うと のこりは？`,
    right: formatMoney(rest),
    wrongs: [rest + 100, rest - 100, rest + 2 * unit, money + price].filter((v) => v > 0).map((v) => formatMoney(v)),
    why: `${money} − ${price} ＝ ${rest}`,
  });
}

// いちばん大きい金額。桁の数が近いものを並べる
function askBig(board, state, level) {
  const candidates =
    level > 1
      ? [
          randomInt(state, 10001, 19999),
          randomInt(state, 9001, 9999),
          randomInt(state, 2, 9) * 10000,
          randomInt(state, 1000, 8999),
          randomInt(state, 101, 999) * 100,
        ]
      : [
          randomInt(state, 1001, 1999),
          randomInt(state, 2001, 2999),
          randomInt(state, 901, 999),
          randomInt(state, 1100, 1190),
          randomInt(state, 3001, 9000),
        ];
  const amounts = shuffle(state, candidates).slice(0, choiceCount(level));
  if (new Set(amounts).size < amounts.length) return null;
  const biggest = Math.max(...amounts);
  const sorted = [...amounts].sort((a, b) => b - a);
  return createQuestion(state, level, {
    kind: 'math',
    key: `big:${biggest}`,
    text: 'いちばん 大きい お金は どれ？',
    right: formatMoney(biggest),
    wrongs: amounts.filter((amount) => amount !== biggest).map((amount) => formatMoney(amount)),
    why: `大きい じゅんに ${sorted.map((amount) => formatMoney(amount)).join('・')}`,
  });
}

export const MATH_QUIZZES = { payback: askPayback, rest: askRest, big: askBig };
