// 試合の結果の画面。記録・コイン・ごほうびの更新も、ここから順番に呼ぶ
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { sfx } from '../sound.js';
import { ROUNDS } from '../stages.js';
import { roundOf } from '../tournament.js';
import { kinetic } from '../uifx.js';
import { matchCoins, extraCoins } from '../coins.js';
import { $ } from '../dom.js';
import { me, cpu } from '../game/actors.js';
import { startPractice, showPracticeOver, startFirstMatch } from '../game/practice-match.js';
import { record, saveRecord } from '../game/profile.js';
import { fx, stage } from '../game/scene-setup.js';
import { startMatch } from '../game/start-match.js';
import { G, play } from '../game/state.js';
import { showCoins } from './coins-view.js';
import { cupOf, cupResult } from './cup-screen.js';
import { spendTicket } from './me-picker.js';
import { showNaviPraise } from './navigator.js';
import { hideNews, overNews } from './news-view.js';
import { trophiesNow, grantGears, celebrateTrophies, capsuleNews, comboNews, freshTiers } from './rewards.js';
import { screens } from './screen-flow.js';
import { survResult } from './survival-screen.js';
import { startTower, towerResult } from './tower-screen.js';

const COINS = CONFIG.coins;

// 結果の見出し。1文字ずつ現れる動きと効果音をつける
export function setOverTitle(text) {
  $('overTitle').innerHTML = kinetic(text, 'pin');
  sfx.text(0.12);
}

// 試合が終わったときに呼ぶ。練習のときは showPracticeOver に任せる
export function showOver() {
  if (G.practice) return showPracticeOver();
  const found = G.ms?.found || []; // この試合で見つけた合体ワザ
  const trophiesBefore = trophiesWithout(found);
  const won = G.match.winner === 'me';
  // この2つは、applyResult でトーナメントとサバイバルが先へ進む前に調べておく
  const cupFinal = !!play.cup && won && isLastRound(play.cup); // トーナメントで優勝した
  const survBoss = !!play.surv?.next?.boss;

  G.phase = 'over';
  // 勝った人をアップで映す。overActed を false にすると、js/game/render.js が喜ぶ動きを始める
  G.closeUp = { who: won ? me : cpu, t: 1 };
  G.overActed = false;
  setOverTitle(won ? (play.tower?.final || cupFinal ? 'ゆうしょう！' : 'しょうり！') : `${cpu.name}の 勝ち`);
  $('overScore').textContent = `${modeText()}${G.match.f.label}　${scoreText(won)}`;

  addToRecord(won);
  const mode = coinMode(cupFinal, survBoss);
  // へんしんチケットは、試合が1つ終わったら使ったことになり、もう返さない
  for (const t of [play.tower && play.towerTicket, play.cup?.tk, play.surv?.tk]) spendTicket(t);
  const resultNews = applyResult(won);
  showNaviPraise(won);
  overNews(won);
  const coinsBefore = record.coins || 0;
  // happen はハプニングのある試合だったか、mult はゴールドに変身しているときのコインの倍率
  showCoins([
    ...matchCoins(COINS, { ...mode, won, happen: G.hapPlayed, mult: CONFIG.variants[me.variant]?.me?.coins || 1 }),
    ...extraCoins(COINS, freshTiers(trophiesBefore), found.length),
  ]);
  $('overUnlock').innerHTML =
    resultNews + comboNews(found) + celebrateTrophies(trophiesBefore) + grantGears() + capsuleNews(coinsBefore);

  play.won = won;
  $('againBtn').textContent = againLabel(won);
  $('menuBtn').textContent = play.tower && !won ? 'タワーへ' : 'メニューへ';
  if (won && (play.tower?.final || cupFinal || G.boss || survBoss)) throwConfetti();
  screens.go('over');
  $('shotBtns').style.display = 'none';
  sfx.bgm(won ? 'victory' : null); // 負けたら BGM を止める
}

const isLastRound = (cup) => cup.round === ROUNDS.length - 1;

// 試合前に取っていたトロフィー。合体ワザは試合中に記録されるので、この試合で見つけた分を除いて数える
function trophiesWithout(found) {
  if (!found.length) return trophiesNow();
  const combos = (record.combos || []).filter((k) => !found.some((c) => c.key === k));
  return trophiesNow({ ...record, combos });
}

function modeText() {
  if (play.tower) return `タワー ${play.tower.floor}階　`;
  if (play.cup) return `${cupOf(play.cup.cup).name} ${roundOf(play.cup).name}　`;
  if (play.surv?.next) return `サバイバル ${play.surv.next.n}人目　`;
  return '';
}

// 取ったゲーム数。ボス HP バトルでは、勝った側に残ったハートか HP
function scoreText(won) {
  const { games } = G.match;
  if (!G.boss) return `${me.name} ${games.me} - ${games.cpu} ${cpu.name}`;
  return won ? `のこり ハート ${G.boss.hearts}` : `${cpu.name}の HP のこり ${G.boss.hp}`;
}

// 勝ち負けを記録して保存する。キャラごとの勝ち負けとコートごとの勝ち数は、ずかんに出す
function addToRecord(won) {
  const total = won ? 'wins' : 'losses';
  record[total] = (record[total] || 0) + 1;
  record.chars = record.chars || {};
  const mine = (record.chars[me.key] = record.chars[me.key] || { w: 0, l: 0 });
  mine[won ? 'w' : 'l']++;
  if (won) {
    record.courts = record.courts || {};
    record.courts[stage.state.court] = (record.courts[stage.state.court] || 0) + 1;
  }
  // ボス HP バトルで倒した数。トロフィー「ボス たいじ」の条件になる
  if (won && G.boss) {
    record.bossHp = record.bossHp || {};
    record.bossHp[cpu.key] = (record.bossHp[cpu.key] || 0) + 1;
  }
  saveRecord();
}

// コインの計算（matchCoins）に渡す、遊んだモードと結果
function coinMode(cupFinal, survBoss) {
  if (play.tower) {
    return { mode: 'tower', floor: play.tower.floor, boss: !!play.tower.boss, final: !!play.tower.final };
  }
  if (play.cup) return { mode: 'cup', final: isLastRound(play.cup), champ: cupFinal };
  if (play.surv) return { mode: 'surv', boss: survBoss };
  return { mode: 'free' };
}

// 遊んでいたモードを先へ進め、そのお知らせの HTML を返す
function applyResult(won) {
  if (play.tower) return towerResult(won);
  if (play.cup) return cupResult(won);
  if (play.surv) return survResult(won);
  return '';
}

// 「もう一度」のボタンの文字。タワーは、勝つと次の階へ進み、負けるともう一度同じ階に挑戦できる
function againLabel(won) {
  if (play.tower && won) return play.tower.final ? 'タワーへ' : '次の 階へ';
  if (play.cup) return won && !play.cup.done ? '次の しあいへ' : 'トーナメントへ';
  if (play.surv) return play.surv.over ? 'サバイバルへ' : '次の しあいへ';
  return 'もう一度';
}

// 優勝したときとボスに勝ったときの紙ふぶき。3回に分けて出す
function throwConfetti() {
  for (let i = 0; i < 3; i++) {
    setTimeout(
      () => {
        if (G.phase === 'over') fx.burst(new THREE.Vector3(me.pos.x, 2.8, me.pos.z), CONFIG.cutin.confetti, 0.8);
      },
      500 + i * 700,
    );
  }
}

// 「もう一度」や「次の しあいへ」を押したとき
function playAgain() {
  hideNews();
  if (play.practice === 'tut') return startFirstMatch(); // 「はじめての練習」の次は試合へ
  if (play.practice) return startPractice(play.practice);
  if (play.cup) {
    sfx.bgm('menu');
    // トーナメント表へもどり、勝ち上がりを見せる
    return screens.go('cup', { after: play.cup.champ === play.cup.me ? 'champ' : play.won ? 'win' : 'lose' });
  }
  if (play.surv) {
    sfx.bgm('menu');
    // 残りのハートを見せてから、次の相手をルーレットで決める
    return screens.go('surv', { after: play.won ? 'win' : play.surv.over ? 'over' : 'lose' });
  }
  if (!play.tower) return startMatch(play.format);
  if (!play.won) return startTower();
  sfx.bgm('menu');
  screens.go('tower', { climb: !play.tower.final, champion: !!play.tower.final });
}

// 「メニューへ」を押したときの行き先
function menuTarget() {
  if (play.practice) return play.practice === 'tut' ? 'menu' : 'practice';
  return play.tower && !play.won ? 'tower' : 'menu';
}

export function initResultScreen() {
  $('againBtn').addEventListener('click', playAgain);
  $('menuBtn').addEventListener('click', () => {
    hideNews();
    sfx.bgm('menu');
    screens.go(menuTarget());
  });
}
