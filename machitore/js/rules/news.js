// 年のニュース：1年に1つ選ばれて、その年の間続く。効果の一部は、店の値段（shops.js）や
// マスのお金（landing.js）を計算する場所で、state.news.id を見て決める
import { CONFIG } from '../config.js';
import { distancesFrom } from './paths.js';
import { pickOne } from './random.js';

const NEWS = CONFIG.news;
// boom：ある種類の店のもうけが増える、expo：博覧会、newtrain：全員にとっきゅうパス、quizcup：クイズの賞金が2倍、
// capfes：カプセルのマスで2つもらえる、stars：3か月ごとにお金が降る、sale：店が安い、bumper：収穫が2倍
const NEWS_IDS = ['boom', 'expo', 'newtrain', 'quizcup', 'capfes', 'stars', 'sale', 'bumper'];
// ニュースが出る月。1年目は4月に対戦が始まり、月のはじめの出来事は5月から起きるので、5月に出す
const NEWS_MONTH = 4;
const FIRST_YEAR_NEWS_MONTH = 5;
// 博覧会の会場にするまちの、最下位のプレイヤーからの歩数
const EXPO_FROM = 5;
const EXPO_TO = 16;
// newtrain：とっきゅうパスの効果が続く手番の数
const EXPRESS_PASS_TURNS = 4;
// お金が降るマスの数と、年ごとの増え方（万円）
const STAR_COUNT = 5;
const STAR_PER_YEAR = 150;

export function createNews(context) {
  const { state, board, emit, roundedForYear, isFeatureOpen } = context;

  // ブームになる店の種類。盤にある種類だけから選ぶ
  function pickBoomCategory() {
    const categories = Object.values(CONFIG.shopEvent.months)
      .flat()
      .filter((category) => board.shops.some((shop) => shop.cat === category));
    return pickOne(state, categories);
  }

  function pickExpoTown() {
    const lastPlayer = context.standings.ranking().at(-1).p;
    const distance = distancesFrom(board, state.players[lastPlayer].at);
    const nearby = board.townIds.filter((town) => {
      const { node } = board.towns[town];
      return distance[node] >= EXPO_FROM && distance[node] <= EXPO_TO && node !== state.goal;
    });
    return pickOne(state, nearby.length ? nearby : board.townIds);
  }

  // マスにお金を置く
  function dropStars() {
    const amount = roundedForYear(NEWS.star, STAR_PER_YEAR);
    const spots = context.drops.scatter(STAR_COUNT, () => amount);
    emit('stars', { spots });
  }

  // 今年のニュースを、まだ出ていないものから選ぶ。全部出ていたら、最初から選び直す
  function announce() {
    const newsMonth = state.year === 1 ? FIRST_YEAR_NEWS_MONTH : NEWS_MONTH;
    if (!isFeatureOpen('news') || state.month !== newsMonth) return;
    let candidates = NEWS_IDS.filter((id) => !state.newsUsed.includes(id));
    if (!candidates.length) {
      state.newsUsed = [];
      candidates = NEWS_IDS;
    }
    const id = pickOne(state, candidates);
    const news = { id, got: [] };
    state.newsUsed.push(id);
    if (id === 'boom') news.cat = pickBoomCategory();
    if (id === 'expo') news.town = pickExpoTown();
    state.news = news;
    if (id === 'newtrain') {
      for (const { fx: effects } of state.players) effects.pass = Math.max(effects.pass || 0, EXPRESS_PASS_TURNS);
    }
    emit('news', { ...news, year: state.year });
    if (id === 'stars') dropStars();
  }

  // 3か月ごとに、またお金を降らせる
  function dropStarsAgain() {
    if (state.news?.id === 'stars' && state.month % 3 === 0) dropStars();
  }

  return { announce, dropStarsAgain };
}
