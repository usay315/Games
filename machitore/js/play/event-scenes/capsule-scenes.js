// カプセルを手に入れる、使う、売る、捨てる
import { formatMoney } from '../../config.js';
import { ITEMS } from '../../rules/items.js';
import { addToZukan } from '../../save/zukan.js';
import { sfx } from '../../sound/effects.js';
import { toast } from '../../ui/dom.js';
import { capsulePanel } from '../../ui/panels/items.js';
import { nameTag, speakerOf } from '../messages.js';

// 別の出来事の途中でもらうもの。カードは出さず、名前だけを浮かべる
const FLOAT_ONLY = ['cheer', 'omikuji', 'friend'];

// ずかんに足す。「3回きっぷ」は残りの回数で id が変わるので、1つにまとめて数える
const addItemToZukan = (itemId) => addToZukan('items', itemId.replace(/^tic\d/, 'tic3'));

export function createCapsuleScenes(context) {
  const { state, stage, hud, panel } = context;
  const { waits, messages, effects } = context;

  return {
    async capsule(event) {
      const player = state.players[event.p];
      if (player.human) addItemToZukan(event.item);
      if (FLOAT_ONLY.includes(event.why)) {
        sfx.open();
        effects.floatText(effects.abovePlayer(event.p), `💊 ${ITEMS[event.item].name}`);
        return;
      }
      sfx.capsule();
      await waits.pause(360);
      sfx.open();
      const card = capsulePanel(panel, event.item, nameTag(player));
      await waits.pause(player.human ? 1150 : 700);
      card.close();
    },

    // 持てる数をこえたので手放した。auto は、本人の番でないときに自動で選ばれたもの
    async discard(event) {
      if (event.auto && !state.players[event.p].human) return;
      const { icon, name } = ITEMS[event.item];
      toast(event.auto ? `カプセルが いっぱいで ${icon}を 手ばなした` : `${icon} ${name}を すてた`, 900);
    },

    async item(event) {
      const player = state.players[event.p];
      const { icon, name } = ITEMS[event.item];
      sfx.special();
      hud.players();
      await messages.tell(`${nameTag(player)}は ${icon} <b>${name}</b>を {使|つか}った！`, speakerOf(player), 750);
      hud.players();
    },

    // カプセルを多く持てるバッグを買った
    async bag(event) {
      sfx.build();
      hud.players();
      toast(`🎒 カプセルを <b>${event.size}こ</b>まで {持|も}てるように なった！`, 1600);
    },

    // カプセル屋で買った
    async bought(event) {
      const player = state.players[event.p];
      sfx.coin(3);
      if (player.human) addItemToZukan(event.item);
      hud.count(event.p, event.left);
      if (player.human) return;
      const { icon, name } = ITEMS[event.item];
      await messages.tell(`${nameTag(player)}は カプセル{屋|や}で ${icon} ${name}を 買った`, speakerOf(player), 900);
    },

    async sold(event) {
      sfx.sold();
      toast(`${ITEMS[event.item].icon} ${formatMoney(event.price)}で 売れた`, 1000);
    },

    // ここから下は、使ったカプセルの効果
    async trade(event) {
      const giveText = event.give ? `「${ITEMS[event.give].name}」を わたした` : 'お{礼|れい}を 言った';
      await messages.tell(`「${ITEMS[event.got].name}」を もらって、${giveText}`, { emoji: '🎁' }, 1500);
    },

    async snail(event) {
      hud.players();
      const target = nameTag(state.players[event.target]);
      await messages.tell(`${target}の さいころが 2か月 はんぶん…`, { emoji: '🐌' }, 1300);
    },

    async bloom(event) {
      const player = nameTag(state.players[event.p]);
      sfx.star();
      stage.spray(stage.tokenFrame(event.p), 30, { colors: ['#ff8fb8', '#ffd23f', '#8fe04a'], speed: 11, life: 1.6 });
      await messages.tell(`${player}の まほうの たねから、お金の 花が さいた！`, { emoji: '🌻' }, 1600);
    },

    async bank(event) {
      sfx.coin(4);
      await messages.tell(
        `<b>${formatMoney(event.v)}</b>を ちょきんばこへ。けっさんで 2わり ふえて もどって くるよ`,
        { emoji: '🐷' },
        1800,
      );
    },
  };
}
