// さいころとマスの移動、飛行機やカプセルで場所が変わること、止まったマスの説明
import { formatMoney } from '../../config.js';
import { store } from '../../save/storage.js';
import { equippedGoods } from '../../save/tickets.js';
import { sfx } from '../../sound/effects.js';
import { placeName, PEST_INFO } from '../../ui/texts.js';
import { nameTag } from '../messages.js';
import { tileInfo } from '../tile-info.js';
import { showNewArea } from './trip-scenes.js';

// さいころを3こ以上振ったときは、急いで進む
const DASH_DICE = 3;
// 1マスにかける時間（ミリ秒）。遠いほど短くし、下限は急ぐかどうかで変える
const STEP_MS = { base: 245, perStep: 11, min: 125, dashMin: 95 };

// 移動中のマスで一緒に見せる出来事を取り出し、後でもう一度見せないように done の印を付ける
function takeEventsOnPath(path, laterEvents) {
  const drops = {}; // マスの番号 → 落ちていたお金を拾った出来事
  const newAreas = {}; // マスの番号 → 初めての県や国に入った出来事
  for (const event of laterEvents) {
    if (event.type === 'money' && event.why === 'drop') {
      drops[event.node] = event;
      event.done = true;
    }
    if (event.type === 'newarea' && path.includes(event.node)) {
      newAreas[event.node] = event;
      event.done = true;
    }
  }
  // by が付いているのは、すれちがいではなくカプセルでうつしたもの
  const touch = laterEvents.find((event) => event.type === 'touch');
  const pestTransfer = touch && !touch.by ? touch : null;
  if (pestTransfer) pestTransfer.done = true;
  return { drops, newAreas, pestTransfer };
}

export function createTravelScenes(context) {
  const { state, board, stage, hud } = context;
  const { waits, messages, effects, mapView } = context;
  const trail = equippedGoods('trail'); // 移動中に出す飾り。旅のきっぷと取りかえて付けたもの
  let isDashing = false;

  // 出目の合計の説明。さいころ1こで足し引きがなければ空文字
  function rollText({ dice, n: total, plus, slow }) {
    const sum = dice.join(' ＋ ');
    if (plus) {
      const plusText = plus > 0 ? `＋ ${plus} 🎵` : `− ${-plus} 🪨`;
      return `${sum}${slow ? '（はんぶん）' : ''} ${plusText} ＝ <b>${total}</b>`;
    }
    if (slow) return `🐌 のろのろ… はんぶんで <b>${total}</b>`;
    return dice.length > 1 ? `${sum} ＝ <b>${total}</b>` : '';
  }

  function pickUpDrop(playerIndex, node, drop) {
    sfx.coin(4);
    stage.spray(stage.map.nodeFrame[node], 16);
    effects.floatText(node, `💰＋${formatMoney(drop.d)}`);
    hud.count(playerIndex, drop.left);
    stage.syncBags();
  }

  return {
    async roll(event) {
      isDashing = event.dice.length >= DASH_DICE;
      sfx.dice();
      await stage.roll(event.dice, sfx.diceHit);
      if (event.twin) {
        sfx.star();
        await messages.shout('ゾロ目！', 900, '🍀 ラッキー！ お金も もらえる');
      }
      const text = rollText(event);
      if (text) await messages.tell(text, {}, event.plus ? 760 : 640);
      else await waits.pause(200);
      await stage.hideDice();
    },

    async move(event, laterEvents) {
      const { p: playerIndex, path } = event;
      const isHuman = state.players[playerIndex].human;
      const { drops, newAreas, pestTransfer } = takeEventsOnPath(path, laterEvents);
      const transferNode = pestTransfer ? path.find((node) => state.players[pestTransfer.to].at === node) : undefined;
      const pestMoves = [];
      let stepCount = 0;

      function onStep(node) {
        if (isHuman && newAreas[node]) showNewArea(context, newAreas[node]);
        sfx.step(stepCount++);
        hud.goalBar(playerIndex, node);
        if (trail && isHuman) stage.spray(stage.map.nodeFrame[node], 7, { colors: trail.colors, speed: 6, life: 0.9 });
        if (drops[node]) pickUpDrop(playerIndex, node, drops[node]);
        if (node === transferNode) {
          sfx.touch();
          pestMoves.push(stage.pestTo(pestTransfer.to));
          effects.floatText(node, '👛 うつった！', true);
        }
        if (state.rb == null && stage.rainbowNode() === node) {
          sfx.rainbow();
          effects.confetti(stage.map.nodeFrame[node], 40, { speed: 13, life: 1.6 });
        }
      }

      stage.setDestinationMarks([]);
      stage.setDestinationPath(0, null);
      sfx.whistle();
      const minStepMs = isDashing ? STEP_MS.dashMin : STEP_MS.min;
      await stage.travel(playerIndex, event.from, path, {
        step: Math.max(minStepMs, STEP_MS.base - path.length * STEP_MS.perStep),
        fast: isDashing,
        onStep,
      });
      await stage.rest(playerIndex);
      stage.settleAll(playerIndex);
      await Promise.all(pestMoves);
      if (!pestTransfer) return;
      hud.players();
      const from = nameTag(state.players[pestTransfer.from]);
      const to = nameTag(state.players[pestTransfer.to]);
      await messages.tell(`${PEST_INFO.name}が ${from}から ${to}に うつった！`, { emoji: '👛' }, 1500);
    },

    // 初めて止まった種類のマスだけ説明する
    async land(event) {
      const seen = store.get('seen', {});
      if (!state.players[event.p].human || seen[event.kind]) return;
      store.set('seen', { ...seen, [event.kind]: 1 });
      const { icon, guide } = tileInfo(event.kind);
      await messages.tell(guide, { emoji: icon }, 2600);
    },

    async onsen(event) {
      const player = state.players[event.p];
      const place = `${placeName(board.towns[event.town])}の 近くの {温泉|おんせん}`;
      sfx.friend();
      hud.players();
      stage.spray(stage.tokenFrame(event.p), 24, { colors: ['#ffffff', '#ffe3d6', '#ffd0b8'], speed: 5, life: 1.8 });
      stage.setPest();
      if (!player.human) {
        messages.note(`♨️ ${nameTag(player)}は ${place}で ひと休み`);
        return;
      }
      const pestText = event.pest ? '。カラッポンも ぐっすり' : '';
      await messages.shout('いい ゆだな〜', 1300, `♨️ ${place}：つぎの さいころが 1こ ふえる${pestText}`);
    },

    async fly(event) {
      sfx.fly();
      mapView.closeOverview();
      await stage.fly(event.p, event.from, event.to);
      await stage.rest(event.p);
      hud.goalBar(event.p);
    },

    // カプセルで、ほかのプレイヤーと場所が入れかわる
    async swap(event) {
      const player = nameTag(state.players[event.p]);
      const target = nameTag(state.players[event.target]);
      sfx.fly();
      await Promise.all([stage.rest(event.p), stage.rest(event.target)]);
      mapView.focusPlayer(event.p);
      hud.goalBar(event.p);
      await messages.tell(`${player}と ${target}の {場所|ばしょ}が いれかわった！`, { emoji: '🔄' }, 1200);
    },

    // カプセルで、ほかのプレイヤーを自分の場所に呼ぶ
    async bell(event) {
      sfx.month();
      await messages.tell(`${nameTag(state.players[event.target])}を ここへ よんだ！`, { emoji: '🔔' }, 900);
      sfx.fly();
      await stage.fly(event.target, event.from, event.to);
      await stage.rest(event.target);
      stage.settleAll();
      hud.goalBar();
    },
  };
}
