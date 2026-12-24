// まちに着いたときの見せ方。目的地への到着、記念写真、おまつり、まちのなかま、ご当地の出来事
import { CONFIG } from '../../config.js';
import { addLandmark, addToZukan, addTown } from '../../save/zukan.js';
import { sfx } from '../../sound/effects.js';
import { friendBody, localBody } from '../../ui/cards.js';
import { toast } from '../../ui/dom.js';
import { landmarkPanel } from '../../ui/panels/landmark.js';
import { LOCAL_EFFECT_TEXT, friendPowerText, placeName, plusPercent } from '../../ui/texts.js';
import { EMOTE } from '../emotes.js';
import { nameTag } from '../messages.js';

export function createTownScenes(context) {
  const { game, state, board, mapData, stage, hud, panel, progress } = context;
  const { waits, messages, effects, emotes, mapView } = context;

  // 初めて見る名所は写真のカードを出し、2回目からは名前だけを浮かべる
  async function showLandmark(landmark, isNew) {
    mapView.closeOverview();
    stage.look(landmark.frame.p, {
      dist: stage.viewRange.start * 0.5,
      pitch: stage.viewRange.pitch - 12,
      k: 3,
    });
    sfx.star();
    stage.bounce(landmark);
    await waits.pause(isNew ? 800 : 300);
    if (!isNew) {
      effects.floatText({ p: landmark.frame.p, up: landmark.frame.up }, `📸 ${landmark.name}`);
      await waits.pause(600);
      return;
    }
    sfx.special();
    effects.confetti(landmark.frame, 34, { speed: 12, life: 1.6 });
    const photo = landmarkPanel(panel, game, landmark, { auto: true, first: true });
    await waits.pause(3000);
    photo.close();
  }

  // 目的地の名物と店の絵文字がとび出す
  function popTownIcons(node) {
    if (progress.isDisposed) return;
    const { town, shops } = board.nodes[node];
    const famousIcons = (board.areas[board.towns[town].area].famous || []).map(({ icon }) => icon);
    const shopIcons = shops.map((shopIndex) => board.shops[shopIndex].icon);
    effects.popIcons(node, [...new Set([...famousIcons, ...shopIcons])].slice(0, 7));
  }

  // 目的地に着いたときの追加のごほうび
  async function showArriveBonus(bonus) {
    if (bonus.includes('exact')) {
      sfx.star();
      await messages.shout('ぴったり！', 800, `ごほうびが ${plusPercent(CONFIG.goal.exact)}`);
    }
    if (bonus.includes('riddle')) {
      sfx.star();
      await messages.shout('めいたんてい！', 1200, 'ヒントが 少ない うちに {着|つ}いた ごほうび');
    }
    if (bonus.includes('friend')) toast('🐾 なかまの おかげで ごほうび アップ！', 1500);
  }

  return {
    // 名所のあるまちに初めて来たら、カメラを寄せる
    async town(event) {
      if (!state.players[event.p].human || board.towns[event.town].mine) return;
      addTown(mapData.id, event.town);
      const landmark = stage.landmarkOf(event.town);
      if (!landmark) return;
      const isNew = addLandmark(mapData.id, event.town);
      if (isNew || event.first) await showLandmark(landmark, isNew);
    },

    async arrive(event) {
      const player = state.players[event.p];
      const town = board.towns[board.nodes[event.node].town];
      mapView.focusPlayer(event.p, { dist: stage.viewRange.start * 0.72 });
      sfx.arrive();
      setTimeout(() => popTownIcons(event.node), 350 / stage.speed);
      stage.hop(event.p, 3);
      for (let i = 0; i < 4; i++) {
        stage.wait(i * 260).then(() => effects.confetti(stage.tokenFrame(event.p), 36, { speed: 14, life: 1.8 }));
      }
      if (player.human) emotes.cpuReact(EMOTE.great, { except: event.p });
      else emotes.cpuReact(EMOTE.joy, { only: event.p });
      await messages.shout('とうちゃく！', 1500, `${player.name}が ${placeName(town)}に 一番のり`);
      await showArriveBonus(event.bonus);
    },

    // 目的地の近くまで来ていた人への「おしい！賞」
    async close(event) {
      sfx.coin(3);
      const rows = event.rows.map((row) => `${nameTag(state.players[row.p])} あと ${row.left}マス`);
      messages.note(`👏 <b>おしい！{賞|しょう}</b>：近くまで 来て いたので もらえるよ<br>${rows.join('・')}`, 4200);
      await waits.pause(500);
    },

    async fest(event) {
      const { fest } = board.towns[event.town];
      if (state.players[event.p].human) addToZukan('fests', `${mapData.id}:${event.town}`);
      sfx.fest();
      effects.confetti(stage.tokenFrame(event.p), 40, { speed: 12, life: 1.6 });
      await messages.shout(fest.name, 1300, `🏮 ${fest.m}月の おまつりに 来た！`);
    },

    async expo(event) {
      sfx.fest();
      await messages.shout('はくらん会！', 1400, `🎪 ${placeName(board.towns[event.town])}の 会場に {着|つ}いた`);
    },

    // まちの店を全部買って、なかまが増えた
    async friend(event) {
      const isHuman = state.players[event.p].human;
      const isFirst = isHuman && addToZukan('friends', `${mapData.id}:${event.town}`);
      sfx.friend();
      effects.confetti(stage.tokenFrame(event.p), 30, { speed: 11, life: 1.5 });
      hud.players();
      const body = friendBody(game.friendOf(event.town), board.towns[event.town], {
        stamp: '<span class="stamp">なかまに<br>なった！</span>',
      });
      await messages.showCard(body, { isHuman, isFirst, ms: 4600 });
    },

    // なかまが力を貸した
    async help(event) {
      const friend = game.friendOf(event.town);
      const helpText = { dice: 'さいころを 1こ ふやして くれた！', gift: 'カプセルを くれた！' }[event.pw];
      sfx.friend();
      effects.floatText(effects.abovePlayer(event.p), friend.icon);
      toast(`${friend.icon} ${friend.name}：${helpText || friendPowerText(event.pw)}`, 1500);
      await waits.pause(500);
    },

    // その県や国ならではの出来事
    async local(event) {
      const local = mapData.events.find(({ area }) => area === event.area);
      const area = board.areas[event.area];
      const isHuman = state.players[event.p].human;
      const isFirst = isHuman && addToZukan('locals', `${mapData.id}:${event.area}`);
      const effectText = LOCAL_EFFECT_TEXT[local.do];
      sfx.special();
      if (isHuman && !isFirst) {
        messages.note(`${local.icon} <b>${local.name}</b>（${placeName(area)}）<br>${effectText}`, 3600);
        await waits.pause(300);
      } else {
        const stamp = isFirst ? '<span class="stamp">はじめて！</span>' : '';
        const body = `${localBody(local, area, { hot: event.hot, stamp })}<p class="evD">${effectText}</p>`;
        await messages.showCard(body, { isHuman, ms: 4000 });
      }
      if (local.do === 'dice' || local.do === 'sale') hud.players();
    },
  };
}
