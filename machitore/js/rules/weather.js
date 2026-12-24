// 天気：予報が出た次の月に、台風、大雨、大雪のどれかが来る。それることもある。
// 予報の地方に店を持つプレイヤーは、先に費用を払えば被害を防げる
import { CONFIG } from '../config.js';
import { roundToTen } from './context.js';
import { nextRandom, pickOne } from './random.js';

const STORM = CONFIG.storm;
// 予報が出る月ごとの、嵐の種類と、来ることがある地方
const STORMS = {
  japan: {
    8: { kind: 'typhoon', regions: ['kyushu', 'shikoku', 'kinki', 'chubu', 'kanto', 'chugoku'] },
    1: { kind: 'snow', regions: ['hokkaido', 'tohoku', 'chubu'] },
  },
  world: {
    8: { kind: 'rain', regions: ['asia', 'namerica', 'europe'] },
    1: { kind: 'snow', regions: ['europe', 'namerica', 'asia'] },
  },
};
// 防げたときの賞金の、年ごとのふえ方（万円）
const PRIZE_PER_YEAR = 80;

export function createWeather(context) {
  const { state, board, emit, roundedForYear, changeMoney, isFeatureOpen } = context;
  const storms = board.id === 'world' ? STORMS.world : STORMS.japan;

  // 地方の中に持っている店。ゆめのタワーは被害を受けないので入れない
  function shopsInRegion(playerIndex, region) {
    const { shopsOf, isDreamTower } = context.shops;
    return shopsOf(playerIndex).filter(
      (shopIndex) => !isDreamTower(shopIndex) && board.towns[board.shops[shopIndex].town].region === region,
    );
  }

  const incomeInRegion = (playerIndex, region) =>
    shopsInRegion(playerIndex, region).reduce((sum, shopIndex) => sum + context.shops.income(shopIndex), 0);

  // 予報を出す。店を持つプレイヤーが多い地方の、上の2つから選ぶ
  function announce() {
    const storm = storms[state.month];
    if (!storm || !isFeatureOpen('weather')) return;
    const candidates = storm.regions
      .map((region) => ({
        region,
        ownerCount: state.players.filter((player) => shopsInRegion(player.i, region).length).length,
      }))
      .filter((row) => row.ownerCount)
      .sort((a, b) => b.ownerCount - a.ownerCount);
    if (!candidates.length) return;
    state.fc = {
      kind: storm.kind,
      region: pickOne(state, candidates.slice(0, 2)).region,
      m: (state.month % 12) + 1,
      odds: pickOne(state, STORM.odds),
      safe: [],
    };
    // 出来事には空の配列を別に渡す。state の配列を渡すと、画面が見る前に中身が変わることがある
    emit('warn', { ...state.fc, safe: [] });
  }

  // 備える費用。備えられない（予報がない、もう備えた、地方に店がない）なら null。天気に強いなかまがいれば 0
  function prepareCost(playerIndex) {
    const forecast = state.fc;
    if (!forecast || forecast.safe.includes(playerIndex)) return null;
    if (!shopsInRegion(playerIndex, forecast.region).length) return null;
    if (context.friends.countWithPower(playerIndex, 'weather')) return 0;
    return Math.max(20, roundToTen(incomeInRegion(playerIndex, forecast.region) * STORM.cost));
  }

  function prepare(playerIndex) {
    const cost = prepareCost(playerIndex);
    if (cost == null || state.players[playerIndex].money < cost) throw new Error('そなえられない');
    state.fc.safe.push(playerIndex);
    emit('prep', { p: playerIndex, price: cost, region: state.fc.region });
    changeMoney(playerIndex, -cost, 'prep');
  }

  // 店を守ったもの。守れなければ null。じょうぶなかさは、ほかで守れないときだけ使ってなくなる
  function findProtection(player, forecast) {
    if (forecast.safe.includes(player.i)) return 'prep';
    if (context.friends.countWithPower(player.i, 'weather')) return 'friend';
    const umbrella = player.items.indexOf('roof');
    if (umbrella < 0) return null;
    player.items.splice(umbrella, 1);
    return 'roof';
  }

  // 1人分の結果。守れたら賞金、守れなければ直す費用
  function damageRow(player, forecast) {
    const shops = shopsInRegion(player.i, forecast.region);
    if (!shops.length) return null;
    const by = findProtection(player, forecast);
    if (by) {
      player.n.safe++;
      return { p: player.i, by, d: roundedForYear(STORM.prize, PRIZE_PER_YEAR), n: shops.length };
    }
    for (const shopIndex of shops) state.shops[shopIndex].z = 1;
    const loss = Math.max(50, roundToTen(incomeInRegion(player.i, forecast.region) * STORM.loss));
    return { p: player.i, by: null, d: -loss, n: shops.length };
  }

  // 予報の月になったら、来るか、それるかを決める
  function strike() {
    const forecast = state.fc;
    if (!forecast || forecast.m !== state.month) return;
    state.fc = null;
    const { kind, region, odds, safe } = forecast;
    const isHit = nextRandom(state) * 10 < odds;
    const rows = isHit ? state.players.map((player) => damageRow(player, forecast)).filter(Boolean) : [];
    emit('storm', { kind, region, hit: isHit, rows, odds, safe });
    for (const row of rows) changeMoney(row.p, row.d, 'storm');
  }

  return { announce, prepareCost, prepare, strike };
}
