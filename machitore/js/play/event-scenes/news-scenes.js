// 年のニュース、天気予報と嵐、新しい線路、ハプニングのマス、流れ星
import { formatMoney } from '../../config.js';
import { learnFeature } from '../../save/features.js';
import { countUp } from '../../save/records.js';
import { sfx } from '../../sound/effects.js';
import { newsBody, warnBody } from '../../ui/cards.js';
import { ruby, sheet, toast } from '../../ui/dom.js';
import { WEATHER, regionName, placeName } from '../../ui/texts.js';
import { nameTag } from '../messages.js';

// ハプニングのマスで起きること。[絵文字, 見出し, 説明]
const HAPPENINGS = {
  wind: ['💨', 'おいかぜ！', '{次|つぎ}の さいころが 1こ ふえる'],
  find: ['💰', 'お金を ひろった！', 'こうばんに とどけたら お{礼|れい}を もらった'],
  gift: ['🎁', 'プレゼント！', 'カプセルを もらった'],
  sale: ['🏷️', '大バーゲン！', '{次|つぎ}に 買う お店が はんがく'],
  lost: ['👛', 'さいふを {落|お}とした！', '近くの マスに ちらばった。ひろった 人の ものに なるよ'],
  fog: ['🌫️', 'こい きり！', '{次|つぎ}の さいころは はんぶん'],
  balloon: ['🎈', 'ききゅうが 来た！', 'どこかの まちへ つれて いって もらおう'],
  party: ['🎉', 'みんなで パーティー！', 'ぜんいんが お金を もらった'],
  tv: ['📺', 'テレビに 出た！', ''], // 説明には、テレビに出た店の名前を入れる
  snow: ['⛄', '雪まつり！', '雪だるま コンテストで しょう金'],
  beach: ['🏖️', '海びらき！', 'すいかわり 大会で しょう金'],
};

// 店が壊れなかった理由
const SAFE_REASON = {
  prep: 'そなえて いたので',
  friend: 'なかまの おかげで',
  roof: '☂️ かさの おかげで',
};

export function createNewsScenes(context) {
  const { game, state, board, mapData, stage, hud, panel, hasHuman } = context;
  const { waits, messages, effects, mapView } = context;

  function lookAtRegion(regionId) {
    const nodes = board.townIds
      .map((id) => board.towns[id])
      .filter((town) => town.region === regionId)
      .map((town) => town.node);
    stage.fit(nodes, { k: 5 });
  }

  const hasShopInRegion = (player, regionId) =>
    game.shopsOf(player.i).some((shopIndex) => board.towns[board.shops[shopIndex].town].region === regionId);

  // 嵐の結果を1人分ずつ伝える文。by は無事だった理由で、店が壊れたときは空
  function stormResultText({ p, by, n: shopCount, d: amount }) {
    const player = nameTag(state.players[p]);
    if (by) return `${player}：🛡️ ${SAFE_REASON[by]} ぶじ！ お{礼|れい} ＋${formatMoney(amount)}`;
    return `${player}：お店 ${shopCount}つを なおす お金 ${formatMoney(amount)}`;
  }

  async function showMissedStorm(event) {
    sfx.star();
    await messages.tell(
      `${regionName(mapData, event.region)}の ${WEATHER[event.kind][1]}は <b>それた！</b> よかったね（10回に ${event.odds}回の よほうだった）`,
      { emoji: '☀️' },
      2300,
    );
  }

  async function showStormHit(event) {
    const [icon, name] = WEATHER[event.kind];
    sfx.wind();
    effects.showStorm(event.kind, 2600 / Math.min(3, stage.speed));
    await messages.shout(`${name}が 来た！`, 1300, `${icon} ${regionName(mapData, event.region)}`);
    for (const row of event.rows) {
      if (row.by && state.players[row.p].human) countUp('safe');
    }
    if (!event.rows.length) return;
    await messages.tell(event.rows.map(stormResultText).join('<br>'), { emoji: icon }, 3000);
  }

  return {
    async news(event) {
      sfx.news();
      hud.calendar();
      hud.players();
      await messages.introduceFeature(
        'news',
        '年の はじめに、1年 つづく <b>ニュース</b>が 出る。日づけの ところを タップすると、いつでも 見られるよ',
        '📰',
      );
      await messages.showCard(newsBody(event, board), { isHuman: hasHuman(), ms: 4600, className: 'nw' });
      if (!event.town) return;
      mapView.lookAtNode(board.towns[event.town].node, { dist: stage.viewRange.start });
      await waits.pause(1000);
      mapView.focusPlayer(state.turn);
    },

    // 天気予報。来月に嵐が来るかもしれない地方を見せる
    async warn(event) {
      sfx.month();
      hud.calendar();
      lookAtRegion(event.region);
      const isRelevant = state.players.some((player) => player.human && hasShopInRegion(player, event.region));
      await messages.showCard(warnBody(event, mapData), {
        isHuman: hasHuman(),
        ms: isRelevant ? 5200 : 2600,
        repeatMs: 2600,
        isFirst: learnFeature('weather') || isRelevant,
      });
      mapView.focusPlayer(state.turn);
    },

    async storm(event) {
      hud.calendar();
      lookAtRegion(event.region);
      await waits.pause(400);
      if (event.hit) await showStormHit(event);
      else await showMissedStorm(event);
      mapView.focusPlayer(state.turn);
    },

    // 嵐に備えた。price が 0 なのは、なかまが手伝ったとき
    async prep(event) {
      const player = nameTag(state.players[event.p]);
      const priceText = event.price ? `（${formatMoney(event.price)}）` : ' なかまが 手つだって くれて、ただ！';
      sfx.shield();
      hud.players();
      await messages.tell(
        `${player}は ${regionName(mapData, event.region)}の お店を そなえた！${priceText}`,
        { emoji: '☂️' },
        1500,
      );
    },

    // 新しい線路か空の道が開通した
    async line(event) {
      const [from, to] = [board.towns[event.a], board.towns[event.b]];
      sfx.whistle();
      stage.fit([from.node, to.node], { k: 5, min: stage.viewRange.start });
      await waits.pause(500);
      await stage.openLine(event.k);
      sfx.build();
      const title = event.kind === 'air' ? '新しい 空の 道！' : '新しい {線路|せんろ}！';
      await messages.shout(title, 1100, `${placeName(from)} 〜 ${placeName(to)}`);
      await messages.introduceFeature(
        'line',
        '10月に 新しい 道が できる。近道に なるかも！（この {遊|あそ}びの 中だけの 道だよ）',
        '🛤️',
      );
      hud.goalBar();
      mapView.focusPlayer(state.turn);
    },

    async happen(event) {
      const player = state.players[event.p];
      const [icon, title, description] = HAPPENINGS[event.id];
      const shop = event.shop != null ? board.shops[event.shop] : null;
      const text = event.id === 'tv' && shop ? `「${shop.name}」が 大人気` : description;
      sfx.special();
      const body = [
        `<span class="e">${icon}</span>`,
        `<h2>${ruby(title)}</h2>`,
        `<p>${ruby(text)}</p>`,
        `<small>${nameTag(player)}</small>`,
      ].join('');
      const card = sheet(panel, `<div class="hapP">${body}</div>`, { veil: false, cls: 'cp' });
      await waits.pause(player.human ? 1700 : 900);
      card.close();
      if (event.spots) stage.syncBags();
    },

    // 流れ星。近くのマスにお金が落ちる
    async stars(event) {
      stage.syncBags();
      sfx.star();
      for (const node of event.spots) stage.spray(stage.map.nodeFrame[node], 10);
      toast(`🌠 ながれ星が ${event.spots.length}つの マスに おちた！`, 1500);
      await waits.pause(400);
    },
  };
}
