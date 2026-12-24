// 店のクイズ。旬の季節と、店の話
import { SEASON_NAME, SEASON_OF_MONTH } from '../config.js';
import { withKana, withoutKana } from '../kana.js';
import { createQuestion } from './quiz-question.js';
import { pickOne } from './random.js';
import { storyByKey } from './shop-stories.js';

// 畑の作物の、しゅうかくの季節（日本だけ）
function askSeason(board, state, level) {
  if (board.id === 'world') return null;
  const seasonsOf = (shop) => new Set(shop.season.map((month) => SEASON_OF_MONTH[month - 1]));
  // 旬が2つの季節にまたがる作物は、答えが1つに決まらない
  const candidates = board.shops.filter((shop) => shop.season && shop.cat === 'farm' && seasonsOf(shop).size === 1);
  if (!candidates.length) return null;
  const shop = pickOne(state, candidates);
  const town = board.towns[shop.town];
  const answer = SEASON_OF_MONTH[shop.season[0] - 1];
  const months = shop.season.map((month) => `${month}月`).join('・');
  return createQuestion(state, level, {
    kind: 'season',
    key: `season:${shop.town}:${withoutKana(shop.name)}`,
    text: `${shop.icon} ${withKana(town.name, town.kana)}の「${shop.name}」。しゅうかくが 多い きせつは？`,
    right: SEASON_NAME[answer],
    wrongs: SEASON_NAME.filter((_, season) => season !== answer),
    why: `${shop.icon} ${months}が しゅうかくの {時期|じき}。この 月に お店を {持|も}っていると お金が 入るよ`,
  });
}

// 店の話（なぜここ？）のクイズ。この対戦でプレイヤーが話を聞いた店からだけ出す。
// storyKey を渡すと、聞いたかどうかによらず、その話から出す（前に間違えた問題の復習）
export function askStory(board, state, player, storyKey = null) {
  const heard = (player?.why || []).filter((key) => !state.asked.includes(`why:${key}`));
  const candidates = storyKey ? [storyKey] : heard;
  const story = candidates.length ? storyByKey(board, pickOne(state, candidates)) : null;
  if (!story) return null;
  const shop = board.shops[story.i];
  const town = board.towns[story.town];
  // 不正解の理由は2つしかないので、むずかしさによらず3択にする
  return createQuestion(state, 1, {
    kind: 'why',
    key: `why:${story.key}`,
    text: `${shop.icon} ${withKana(town.name, town.kana)}の「${shop.name}」。なぜ ここに ある？`,
    right: story.right,
    wrongs: story.wrong,
    why: story.text,
  });
}

export const SHOP_QUIZZES = {
  season: askSeason,
  why: (board, state, level, areas, player) => askStory(board, state, player),
};
