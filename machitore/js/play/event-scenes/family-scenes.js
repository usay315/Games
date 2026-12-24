// プレイヤーどうしの関わり。じゃんけん、ノリノリ、ふしぎな石、お金を分ける、けっせん
import { CONFIG, formatMoney } from '../../config.js';
import { learnFeature } from '../../save/features.js';
import { sfx } from '../../sound/effects.js';
import { duelPanel, jankenResultPanel } from '../../ui/panels/party.js';
import { placeName } from '../../ui/texts.js';
import { EMOTE } from '../emotes.js';
import { nameTag } from '../messages.js';

export function createFamilyScenes(context) {
  const { game, state, board, stage, hud, panel } = context;
  const { waits, messages, effects, emotes, mapView } = context;

  // CPU どうしのじゃんけんは、結果だけを知らせる
  function noteCpuJanken({ p, q, win, end }) {
    if (win >= 0) emotes.cpuReact(EMOTE.joy, { only: win });
    if (!end) return;
    const result = win >= 0 ? `${nameTag(state.players[win])}の {勝|か}ち` : 'なかよし{賞|しょう}';
    messages.note(`✊ ${nameTag(state.players[p])}と ${nameTag(state.players[q])}が じゃんけん！ ${result}`);
  }

  return {
    // win は勝った人の番号で、あいこなら -1。end が false なら、もう一度する
    async janken(event) {
      if (!state.players[event.p].human && !state.players[event.q].human) {
        noteCpuJanken(event);
        return;
      }
      learnFeature('janken');
      sfx.dice();
      await messages.shout('じゃん けん…', 620);
      sfx.special();
      const result = jankenResultPanel(panel, game, event);
      if (event.win >= 0) {
        if (state.players[event.win].human) sfx.right();
        else sfx.pop();
        effects.confetti(stage.tokenFrame(event.win), 26, { speed: 11, life: 1.4 });
      }
      await waits.pause(event.end ? 1500 : 900);
      result.close();
    },

    async nori(event) {
      const { months, plus } = CONFIG.party.nori;
      sfx.fest();
      hud.players();
      effects.confetti(stage.tokenFrame(event.p), 34, { speed: 12, life: 1.6 });
      await messages.introduceFeature(
        'nori',
        `<b>ノリノリ</b>：はなれて まけて いる 人が なれる。${months}か月 さいころに <b>＋${plus}</b>、赤の マスでも へらない！`,
        '🎵',
      );
      messages.note(`🎵 <b>ノリノリ！</b> ${nameTag(state.players[event.p])}は ${months}か月 さいころ ＋${plus}`, 3000);
      emotes.cpuReact(EMOTE.determined, { only: event.p });
    },

    // ノリノリの間に赤のマスに止まった
    async noriguard(event) {
      sfx.shield();
      effects.floatText(effects.abovePlayer(event.p), '🎵 へらない！');
      await waits.pause(600);
    },

    // ふしぎな石を拾った。運ぶ先のまちを地図で見せる
    async rock(event) {
      hud.players();
      const player = state.players[event.p];
      if (!player.human) return;
      learnFeature('rock');
      sfx.special();
      const town = board.towns[event.town];
      mapView.lookAtNode(town.node, { dist: stage.viewRange.start * 1.2, k: 4 });
      const distance = game.distance(town.node, player.at);
      await messages.tell(
        `🪨 <b>ふしぎな 石</b>を <b>${placeName(town)}</b>へ はこぼう！ さいころは 1 {減|へ}るけど、{宝物|たからもの}かも（あと ${distance}マス）`,
        { emoji: '🔬' },
        3000,
      );
      mapView.focusPlayer(event.p);
    },

    // ふしぎな石を届けた
    async treasure(event) {
      sfx.special();
      hud.players();
      stage.spray(stage.tokenFrame(event.p), 50, { colors: ['#ffd23f', '#fff6c2', '#6ff7ff'], speed: 14, life: 1.9 });
      const town = placeName(board.towns[event.town]);
      await messages.shout(
        '{宝物|たからもの}だった！',
        1700,
        `💎 ${state.players[event.p].name}が ふしぎな 石を ${town}へ とどけた`,
      );
      emotes.cpuReact(EMOTE.great, { except: event.p });
    },

    async give(event) {
      const player = nameTag(state.players[event.p]);
      const target = nameTag(state.players[event.target]);
      sfx.friend();
      await messages.tell(
        `${player}が ${target}に <b>${formatMoney(event.v)}</b>を わけた。ありがとう！`,
        { emoji: '🤝' },
        1600,
      );
    },

    // けっせん。全員が、同じくらいの価値の店を持って始める
    async duel(event) {
      sfx.news();
      for (const shopIndex of event.rows.flatMap((row) => row.shops)) {
        stage.setShop(shopIndex);
        stage.repaint(board.towns[board.shops[shopIndex].town].area);
      }
      const result = duelPanel(panel, game, event);
      await waits.pause(5200);
      result.close();
      hud.players();
    },
  };
}
