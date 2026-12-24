// きっぷの交換、クイズ大会、じゃんけん、スタンプ、宝物、ノリノリ、けっせんを見る
import { MAPS } from '../maps.mjs';
import { BUTTONS } from '../page-robot.mjs';

const PLAYERS = [0, 1, 2, 3];

async function visitTickets(tour) {
  await tour.go('tickets');
  await tour.waitFor('.tixL');
  await tour.shot('e01-tickets');
  await tour.tap('[data-g="t-sakura"]');
  await tour.shot('e02-ticket-ask');
}

async function visitCupAndJanken(tour) {
  await tour.returnToTitle();
  await tour.resumeSave(0, BUTTONS.quizChoice);
  await tour.shot('e03-cup-quiz');
  await tour.returnToTitle();
  await tour.resumeSave(2, '.janB');
  await tour.shot('e04-janken-ask');
  await tour.tap('[data-h="0"]');
  await tour.wait(200);
  await tour.waitFor('.janB');
  await tour.shot('e05-janken-ask2');
}

async function visitEmotes(tour) {
  await tour.returnToTitle();
  await tour.resumeSave(1, BUTTONS.roll);
  await tour.tap('[data-t="emo"]');
  await tour.waitFor('.emoT');
  await tour.shot('e06-emote');
  await tour.tap('[data-e="0"]');
  await tour.waitFor('.emoB');
  await tour.wait(150);
  await tour.shot('e07-emote-on');
}

async function visitPartyEvents(tour) {
  const town = MAPS[tour.mapId].trios[0].towns[0];
  await tour.shotEvent({ type: 'janken', p: 0, q: 1, a: 0, b: 1, win: 0, n: 1, end: true }, '.janV', 'e08-janken');
  await tour.shotEvent({ type: 'cup', act: 'open', year: 1 }, '.shout', 'e09-cup-open');
  await tour.shotEvent(
    { type: 'cup', act: 'end', all: true, rows: PLAYERS.map((p) => ({ p, ok: true, d: 800 })) },
    '.cupR',
    'e10-cup-end',
  );
  await tour.shotEvent({ type: 'treasure', p: 0, town }, '.shout', 'e11-treasure');
  await tour.shotEvent({ type: 'rock', p: 0, town }, '.say', 'e12-rock');
  await tour.shotEvent({ type: 'nori', p: 0 }, '.say, .shout', 'e13-nori');
  // 店の番号は、プレイヤーごとに5つずつ
  const duelRows = PLAYERS.map((p) => ({ p, shops: [0, 1, 2, 3, 4].map((i) => p * 5 + i), v: 3200 + p * 40 }));
  await tour.shotEvent({ type: 'duel', rows: duelRows }, '.duelR', 'e14-duel');
}

async function visitDuelSetup(tour) {
  await tour.returnToTitle();
  await tour.go('mapSelect');
  await tour.waitFor(`[data-m="${tour.mapId}"]`);
  await tour.tap(`[data-m="${tour.mapId}"]`);
  await tour.waitFor('[data-start]');
  await tour.tap('[data-seg="years"] [data-v="duel"]');
  await tour.wait(80);
  await tour.shot('e15-setup-duel');
}

export async function tourFamily(tour) {
  await tour.makeSaves('saveCupNoriAndJanken', tour.mapId);
  await visitTickets(tour);
  await visitCupAndJanken(tour);
  await visitEmotes(tour);
  await visitPartyEvents(tour);
  await visitDuelSetup(tour);
}
