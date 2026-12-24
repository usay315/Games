// カラッポン。くっつく、うつる、いたずらをする、防ぐ、育つ、眠る
import { formatMoney } from '../../config.js';
import { ITEMS } from '../../rules/items.js';
import { sfx } from '../../sound/effects.js';
import { playBgm } from '../../sound/sound.js';
import { PEST_INFO } from '../../ui/texts.js';
import { EMOTE } from '../emotes.js';
import { nameTag } from '../messages.js';

// お金かカプセルを食べるいたずら
const EATING = ['eat', 'gobble', 'item'];
const MISCHIEF_EMOJI = { sleep: '😴', nap: '😴', gift: '🎁' };

function mischiefText({ act, form, d: amount = 0, item }) {
  const name = PEST_INFO.form[form];
  const itemName = item ? ITEMS[item].name : '';
  return {
    eat: `${name}が お金を ぱくっ！ <b>${formatMoney(amount)}</b> 食べられた`,
    gobble: `${name}が 大あばれ！ <b>${formatMoney(amount)}</b>と「${itemName}」を 食べられた`,
    item: `${name}が カプセル「${itemName}」を 食べちゃった`,
    slow: `${name}が 足に からまる… {次|つぎ}の さいころが はんぶん`,
    empty: `${name}は お金を さがしたけど、おさいふは 空っぽ！ {助|たす}かった`,
    nap: `${name}は おひるね中。今月は 何も しなかった`,
    gift: `${name}が おなかの お金を 少し くれた！`,
    sleep: `${name}は ぐっすり ねている`,
  }[act];
}

// soap は「せっけん」のカプセルで小さくしたとき、tired はギガの期間が終わったとき
function evolveText({ form, soap, tired }) {
  if (soap) return '🧼 きれいに なって、チビに もどった！';
  if (tired) return 'つかれて 小さく なった';
  return form === 'giga' ? 'お金を たくさん 食べるぞ！ だれかに うつそう' : 'ひとまわり 大きく なった';
}

export function createPestScenes(context) {
  const { game, state, stage, hud } = context;
  const { waits, messages, emotes, mapView, music } = context;

  function shieldText({ by, p, town }) {
    const player = nameTag(state.players[p]);
    if (by === 'friend') {
      const friend = game.happenings.friendOf(town);
      return `${friend.icon} なかまの「${friend.name}」が ${player}を {守|まも}った！`;
    }
    if (by === 'charm') return `🧿 おまもりが ${player}を {守|まも}った！`;
    return `${player}は いたずらを ふせいだ！`;
  }

  return {
    // 目的地からいちばん遠いプレイヤーにくっつく
    async pest(event) {
      emotes.cpuReact(EMOTE.shock, { only: event.p });
      sfx.pest();
      mapView.focusPlayer(event.p);
      hud.players();
      messages.note(
        `👛 もくてきちから いちばん 遠い ${nameTag(state.players[event.p])}に、<b>${PEST_INFO.name}</b>が くっついた！`,
        3000,
      );
      await stage.pestTo(event.p);
      await waits.pause(350);
    },

    // カプセルでうつした。すれちがってうつったときは、移動（move）と一緒に見せる
    async touch(event) {
      sfx.touch();
      await stage.pestTo(event.to);
      hud.players();
      const target = nameTag(state.players[event.to]);
      await messages.tell(`${PEST_INFO.name}を ${target}に うつした！`, { emoji: '🧹' }, 1300);
    },

    async mischief(event) {
      mapView.focusPlayer(event.p, { dist: stage.viewRange.start * 0.8 });
      if (EATING.includes(event.act)) {
        if (event.form === 'giga') sfx.giga();
        else sfx.bite();
        stage.pest.bite();
      } else sfx.pest();
      await messages.tell(mischiefText(event), { emoji: MISCHIEF_EMOJI[event.act] || '👛' }, 1800);
    },

    async shield(event) {
      sfx.shield();
      stage.spray(stage.tokenFrame(event.p), 20, { colors: ['#6ff7ff', '#ffffff'], speed: 10 });
      await messages.tell(shieldText(event), { emoji: '🛡️' }, 1200);
    },

    // 大きさが変わった
    async evolve(event) {
      if (event.form === 'giga') sfx.giga();
      else sfx.pest();
      stage.setPest(event.p);
      if (event.form === 'giga') playBgm('giga');
      else if (event.tired) music.play();
      await messages.shout(PEST_INFO.form[event.form], 1500, evolveText(event));
    },

    // 食べたお金が、近くのマスに散らばった
    async burst(event) {
      sfx.coin(8);
      stage.syncBags();
      for (const node of event.spots) stage.spray(stage.map.nodeFrame[node], 10);
      messages.note(
        `💰 ${PEST_INFO.name}の おなかから <b>${formatMoney(event.total)}</b>！ ちらばった ふくろは、だれでも ひろえるよ`,
        3800,
      );
      await waits.pause(700);
    },

    // カプセルで眠らせた
    async sleep() {
      stage.setPest();
      hud.players();
      await messages.tell(`${PEST_INFO.name}は おなかいっぱい。3か月 ねむるよ`, { emoji: '🍩' }, 1300);
    },

    // 「みんなで」の遊び方では、うつさずに2人で眠らせる
    async chase(event) {
      const player = nameTag(state.players[event.p]);
      const partner = nameTag(state.players[event.with]);
      sfx.shield();
      await messages.tell(
        `${player}と ${partner}が 力を 合わせて、${PEST_INFO.name}を ねむらせた！`,
        { emoji: '😴' },
        1700,
      );
    },
  };
}
