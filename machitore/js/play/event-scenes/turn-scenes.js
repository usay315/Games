// 遊びの始まり、新しい目的地、手番の交代
import { PLAYER_COLORS } from '../../characters.js';
import { formatMoney } from '../../config.js';
import { sfx } from '../../sound/effects.js';
import { faceImage, htmlToElement } from '../../ui/dom.js';
import { placeName } from '../../ui/texts.js';
import { isBrief } from '../speed-control.js';

export function createTurnScenes(context) {
  const { game, state, board, mapData, stage, hud, panel, playLog } = context;
  const { waits, messages, effects, mapView, music, speedControl } = context;

  const distanceBetween = (nodeA, nodeB) => stage.map.nodeFrame[nodeA].p.distanceTo(stage.map.nodeFrame[nodeB].p);

  // 目的地の近くのまちを光が走り、だんだん遅くなって目的地で止まる
  async function spinRoulette(goalNode) {
    const nearby = board.townIds
      .map((id) => board.towns[id].node)
      .filter((node) => node !== goalNode)
      .sort((a, b) => distanceBetween(a, goalNode) - distanceBetween(b, goalNode))
      .slice(0, 18);
    const stops = nearby.sort(() => Math.random() - 0.5).slice(0, 8);
    sfx.capsule();
    stage.fit([goalNode, ...stops], { k: 7, max: stage.viewRange.far * 1.2 });
    await waits.pause(260);
    await stage.roulette(goalNode, stops, sfx.spin);
  }

  // だれの手番かの札。1人で遊ぶときの、その人の手番には出さない
  async function showTurnCard(player) {
    const humanCount = state.players.filter(({ human }) => human).length;
    if (player.human && humanCount <= 1) return;
    if (speedControl.isSkipping() || (!player.human && isBrief())) return;
    const style = `--c:${PLAYER_COLORS[player.i]}`;
    const card = htmlToElement(
      `<div class="turnCard" style="${style}">${faceImage(player.char)}${player.name}の ばん</div>`,
    );
    panel.append(card);
    if (player.human) sfx.whistle();
    await waits.pause(player.human ? 720 : 480);
    card.remove();
  }

  return {
    async start(event) {
      state.players.forEach((player) => {
        stage.rest(player.i, true);
        hud.count(player.i, event.each?.[player.i] ?? event.money, 900);
      });
      stage.lookAtPlayer(0, { dist: stage.viewRange.start * 1.15 });
      sfx.whistle();
      await messages.shout('しゅっぱつ！', 1500, `${placeName(board.towns[event.town])}から スタート`);
      if (isBrief()) return;
      await messages.tell(
        `みんなに <b>${formatMoney(event.money)}</b>と カプセルを くばったよ。お店を 買って、もうけを ふやそう！`,
        { emoji: '🎒' },
        2600,
      );
      if (!state.opts.coop) return;
      await messages.tell(
        `<b>みんなで</b>：みんなの そうしさんを 足して <b>${formatMoney(game.team().target)}</b>を めざそう！ お金は わけ合えるよ`,
        { emoji: '🤝' },
        4200,
      );
    },

    async goal(event) {
      stage.setGoal();
      hud.setGoal();
      hud.goalBar();
      const town = board.towns[board.nodes[event.node].town];
      if (!event.known) {
        sfx.month();
        await messages.shout('なぞなぞの もくてきち', 1300);
        await messages.tell(`ヒント①「${town.hint}」。どこの まちかな？`, { emoji: '🕵️' }, 4200);
        return;
      }
      if (!isBrief() && !speedControl.isFast()) await spinRoulette(event.node);
      const isHumanTurn = state.players[state.turn].human;
      mapView.lookAtNode(event.node, { dist: stage.viewRange.start * 1.3, k: isHumanTurn ? 3 : 5 });
      await waits.pause(speedControl.isFast() ? 700 : 320);
      sfx.arrive();
      effects.confetti(stage.map.nodeFrame[event.node], 40, { speed: 13, life: 1.6 });
      const area = board.areas[town.area];
      const region = mapData.regions.find(({ id }) => id === town.region);
      const areaText = town.name === area.name ? '' : `・${placeName(area)}`;
      await messages.shout(placeName(town), 1350, `つぎの もくてきち（${region.name}${areaText}）`);
      const landmark = stage.markOf(town.id);
      if (landmark) stage.bounce(landmark);
      if (!isBrief()) messages.note(`🚩 ${town.fact || town.hint}`, 5200);
    },

    async turn(event) {
      const player = state.players[event.p];
      hud.all();
      playLog.turn(event.p, state);
      if (player.human) music.play();
      speedControl.startTurn(player.human);
      mapView.focusPlayer(event.p);
      await showTurnCard(player);
    },

    async again(event) {
      sfx.whistle();
      await messages.shout('もう一回！', 1000, `${state.players[event.p].name}の 番が つづく`);
    },
  };
}
