// お金の動きと店。買う、育てる、売る、まちのスター、ゆめのタワー
import { CONFIG, formatMoney } from '../../config.js';
import { countUp } from '../../save/records.js';
import { addShop } from '../../save/zukan.js';
import { sfx } from '../../sound/effects.js';
import { toast } from '../../ui/dom.js';
import { placeName } from '../../ui/texts.js';
import { nameTag, speakerOf } from '../messages.js';

// お金が動いた理由（money の why）ごとの見せ方。下の2つの表にない理由では、音を鳴らし、もらったときは星も散らす。

// 別の出来事で見せるので、金額の表示だけを合わせるもの
const COUNT_ONLY = ['income', 'leader', 'debt', 'buy', 'grow', 'bank', 'store', 'prep', 'sellshop'];
// 別の出来事と一緒に、駒の上に金額を浮かべるもの
const FLOAT_ONLY = [
  'cheer',
  'close',
  'harvest',
  'catday',
  'storm',
  'omikuji',
  'give',
  'cake',
  'half',
  'areas',
  'jan',
  'cup',
];
// 後に続く演出があるので、待ち時間を短くするもの
const SHORT_WAIT = ['local', 'trio', 'expo', 'rainbow', 'mission', 'fest'];

function waitAfterMoney(why) {
  if (why === 'goal') return 900;
  return SHORT_WAIT.includes(why) ? 420 : 620;
}

export function createShopScenes(context) {
  const { state, board, mapData, stage, hud } = context;
  const { waits, messages, effects, mapView } = context;

  const areaOfShop = (shopIndex) => board.towns[board.shops[shopIndex].town].area;

  return {
    async money(event) {
      const amountText = `${event.d > 0 ? '＋' : ''}${formatMoney(event.d)}`;
      const isGain = event.d > 0;
      if (COUNT_ONLY.includes(event.why)) {
        hud.count(event.p, event.left);
        return;
      }
      if (FLOAT_ONLY.includes(event.why)) {
        effects.floatText(effects.abovePlayer(event.p), amountText, event.d < 0);
        hud.count(event.p, event.left);
        return;
      }
      if (isGain) sfx.coin(event.why === 'goal' ? 8 : 3);
      else sfx.lose();
      effects.floatText(effects.abovePlayer(event.p), amountText, !isGain);
      hud.count(event.p, event.left);
      if (isGain) stage.spray(stage.tokenFrame(event.p), Math.min(40, 8 + Math.floor(event.d / 80)));
      if (event.cat) toast('🐱 まねきねこ！ 3ばい', 1000);
      await waits.pause(waitAfterMoney(event.why));
    },

    async buy(event) {
      const shop = board.shops[event.shop];
      const { node: townNode, town: townId } = shop;
      const player = state.players[event.p];
      if (shop.cat === 'dream') return; // ゆめのタワーは dream で見せる
      sfx.build();
      if (player.human && !board.towns[townId].mine) {
        addShop(mapData.id, `${townId}:${board.nodes[townNode].shops.indexOf(event.shop)}`);
      }
      if (townNode !== player.at) {
        mapView.lookAtNode(townNode);
        await waits.pause(600);
      }
      stage.repaint(areaOfShop(event.shop));
      hud.players();
      await stage.popShop(event.shop);
      effects.floatText(effects.shopPosition(event.shop), `${shop.icon} ${shop.name}`);
      if (player.human) return;
      await messages.tell(
        `${nameTag(player)}が ${placeName(board.towns[townId])}の「${shop.name}」を 買った`,
        speakerOf(player),
        1000,
      );
    },

    // 店の段階が上がった。price が 0 のときはカプセルの効果で、離れたまちの店も育つ
    async grow(event) {
      const shop = board.shops[event.shop];
      const player = state.players[event.p];
      const isFree = event.price === 0;
      sfx.build();
      if (isFree) {
        mapView.lookAtNode(shop.node);
        await waits.pause(500);
      }
      await stage.popShop(event.shop, 0.7);
      effects.floatText(effects.shopPosition(event.shop), `${'⭐'.repeat(event.level)} もうけ ＋`);
      if (!player.human || isFree) {
        await messages.tell(
          `${nameTag(player)}の「${shop.name}」が ⭐${event.level}に {育|そだ}った！`,
          speakerOf(player),
          1000,
        );
      }
      if (isFree) mapView.focusPlayer(event.p);
    },

    async soldshop(event) {
      const shop = board.shops[event.shop];
      sfx.sold();
      stage.setShop(event.shop);
      stage.syncStars();
      stage.repaint(areaOfShop(event.shop));
      hud.players();
      toast(`${shop.icon} ${shop.name}を ${formatMoney(event.price)}で 売った`, 1500);
    },

    // まちの店が1人の持ち物でそろった
    async star(event) {
      if (state.players[event.p].human) countUp('star');
      stage.syncStars();
      sfx.star();
      effects.confetti(stage.tokenFrame(event.p), 40, { speed: 12, life: 1.5 });
      const town = placeName(board.towns[event.town]);
      await messages.shout(
        'まちの スター！',
        1200,
        `${town}の お店が ぜんぶ そろった。もうけ ${CONFIG.shop.fullTown}{倍|ばい}`,
      );
    },

    // カプセルの「大売り出し」
    async flag(event) {
      mapView.lookAtNode(board.shops[event.shop].node);
      await waits.pause(450);
      sfx.fest();
      effects.floatText(effects.shopPosition(event.shop), '🎏 大売り出し！');
      effects.confettiAtShop(event.shop, event.p, 24);
      await waits.pause(900);
      mapView.focusPlayer(event.p);
    },

    // ゆめのタワーを建てた
    async dream(event) {
      const player = state.players[event.p];
      if (player.human) countUp('dream');
      stage.look(stage.shopFrame(event.shop).p, { dist: stage.viewRange.start * 0.6, k: 3 });
      await waits.pause(700);
      sfx.special();
      await stage.popShop(event.shop);
      sfx.arrive();
      for (let i = 0; i < 4; i++) {
        stage.wait(i * 240).then(() => effects.confettiAtShop(event.shop, event.p, 44, { speed: 15, life: 2 }));
      }
      hud.players();
      await messages.shout(
        `${board.shops[event.shop].name}！`,
        2300,
        `🗼 ${player.name}が たてた！ みんなの 青の マスが ${CONFIG.dream.plus}{倍|ばい}`,
      );
    },
  };
}
