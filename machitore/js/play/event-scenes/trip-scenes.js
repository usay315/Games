// 目的地へ行く途中の楽しみ。よりみちミッション、県や国のスタンプ、半分の賞、三大めぐり、にじいろ列車
import { CONFIG } from '../../config.js';
import { countUp } from '../../save/records.js';
import { addToZukan } from '../../save/zukan.js';
import { sfx } from '../../sound/effects.js';
import { trioBody } from '../../ui/cards.js';
import { toast } from '../../ui/dom.js';
import { placeName, missionIcon, missionText } from '../../ui/texts.js';
import { nameTag } from '../messages.js';

// 初めて入った県や国を、ずかんに足して名物の絵文字を出す。移動の途中でも、travel-scenes.js から呼ぶ
export function showNewArea({ board, mapData, effects }, event) {
  const area = board.areas[event.area];
  const icon = area.famous?.[0]?.icon ?? '📍';
  addToZukan('areas', `${mapData.id}:${event.area}`);
  sfx.pop();
  effects.floatText(event.node, `${icon} ${placeName(area)}`);
}

const lastPlaceText = (rate) => `（びりの 人は ${rate}{倍|ばい}）`;

export function createTripScenes(context) {
  const { state, board, mapData, stage, hud } = context;
  const { waits, messages, effects, mapView, speedControl } = context;

  async function rainbowCome(event) {
    sfx.rainbow();
    mapView.lookAtNode(event.at, { dist: stage.viewRange.start * 1.1, k: 5 });
    await waits.pause(500);
    await stage.rainbow('come', event);
    await messages.shout('にじいろ{列車|れっしゃ}！', 1500, '🌈 {追|お}いついたら いい ことが あるよ');
    await messages.introduceFeature(
      'rainbow',
      `<b>にじいろ{列車|れっしゃ}</b>と 同じ マスを 通ると、お金と カプセルが もらえる。${CONFIG.rainbow.stay}か月で いなく なるよ`,
      '🌈',
    );
    mapView.focusPlayer(state.turn);
  }

  async function rainbowCatch(event) {
    const player = state.players[event.p];
    if (player.human) countUp('rainbow');
    sfx.rainbow();
    stage.rainbow('catch', event);
    const lastText = event.last ? lastPlaceText(CONFIG.rainbow.lastPlaceRate) : '';
    const text = `🌈 ${player.name}が にじいろ{列車|れっしゃ}に {追|お}いついた${lastText}`;
    await messages.shout('つかまえた！', 1500, text);
  }

  async function rainbowBye(event) {
    stage.rainbow('bye', event);
    await waits.pause(200);
    toast('🌈 にじいろ{列車|れっしゃ}は 空へ 帰って いった', 1400);
  }

  return {
    async mission(event) {
      const player = state.players[event.p];
      if (!player.human) return;
      sfx.news();
      const isFirst = await messages.introduceFeature(
        'mission',
        '<b>よりみち ミッション</b>：もくてきちへ 行く とちゅうの 小さな 目あて。できたら お金が もらえる。上の 赤い ところを タップすると、いつでも 見られるよ',
        '📌',
      );
      const mission = `${missionIcon(event.m)} ${missionText(event.m, board)}`;
      messages.note(`📌 ${nameTag(player)}の ミッション<br><b>${mission}</b>`, isFirst ? 5000 : 3800);
    },

    // ミッションを果たした
    async msdone(event) {
      const player = state.players[event.p];
      hud.players();
      if (!player.human && speedControl.isFast()) return;
      sfx.arrive();
      effects.confetti(stage.tokenFrame(event.p), 34, { speed: 12, life: 1.6 });
      if (!player.human) {
        messages.note(`📌 ${nameTag(player)}が ミッションを クリア！`);
        return;
      }
      const lastText = event.last ? lastPlaceText(CONFIG.trip.lastPlaceRate) : '';
      await messages.shout('ミッション クリア！', 1000, `📌 ${missionText(event.m, board)}${lastText}`);
    },

    async newarea(event) {
      if (state.players[event.p].human) showNewArea(context, event);
    },

    // 県や国のスタンプが、決まった数だけたまった
    async areas(event) {
      const player = state.players[event.p];
      const stampName = mapData.id === 'world' ? '🌐 国' : '🗾 {県|けん}';
      if (player.human) sfx.star();
      messages.note(`${stampName}の スタンプが <b>${event.n}こ</b>！ ${nameTag(player)}に ごほうび`);
    },

    // 目的地までの道の半分を過ぎた
    async half(event) {
      sfx.coin(4);
      hud.goalBar(event.p);
      messages.note(`🏁 <b>半分 こえた！</b> ${nameTag(state.players[event.p])}は あと ${event.left}マス`);
    },

    async trio(event) {
      const trio = mapData.trios.find(({ id }) => id === event.id);
      const player = state.players[event.p];
      const visitedTowns = trio.towns.filter((townId) => player.visited[townId]);
      const isFirst = player.human && addToZukan('trios', `${mapData.id}:${event.id}:${event.town}`);
      sfx.star();
      const body = trioBody(trio, board.towns, visitedTowns);
      await messages.showCard(body, { isHuman: player.human, isFirst, ms: 3600, repeatMs: 1800 });
      if (event.n !== 3) return; // 3つ目でなければ、カードだけ
      sfx.arrive();
      effects.confetti(stage.tokenFrame(event.p), 50, { speed: 13, life: 1.8 });
      await messages.shout('ぜんぶ めぐった！', 1500, `${trio.icon} ${trio.name}`);
    },

    async rainbow(event) {
      if (event.act === 'come') await rainbowCome(event);
      else if (event.act === 'catch') await rainbowCatch(event);
      else if (event.act === 'bye') await rainbowBye(event);
      // 列車が進むだけのときは、手番を待たせない
      else stage.rainbow('move', event);
    },
  };
}
