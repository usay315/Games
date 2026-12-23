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
import { trophiesNow, gearNews, trophyNews, capsuleNews, comboNews, freshTiers } from './rewards.js';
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
  // 試合前に取っていたトロフィー。合体ワザは試合中に記録されるので、この試合で見つけた分を除いて数える
  const found = G.ms?.found || [];
  const trophies0 = trophiesNow(
    found.length ? { ...record, combos: (record.combos || []).filter((k) => !found.some((c) => c.key === k)) } : record,
  );
  G.phase = 'over';
  const m = G.match;
  const won = m.winner === 'me';
  // 勝った人をアップで映す。overT を 0 にすると、js/game/render.js が喜ぶ動きを始める
  G.closeUp = { who: won ? me : cpu, t: 1 };
  G.overT = 0;
  const cupFinal = play.cup && won && play.cup.round === ROUNDS.length - 1; // トーナメントで優勝した
  setOverTitle(won ? (play.tower?.final || cupFinal ? 'ゆうしょう！' : 'しょうり！') : `${cpu.name}の 勝ち`);
  $('overScore').textContent =
    `${play.tower ? `タワー ${play.tower.floor}階　` : play.cup ? `${cupOf(play.cup.cup).name} ${roundOf(play.cup).name}　` : play.surv?.next ? `サバイバル ${play.surv.next.n}人目　` : ''}${m.f.label}　${
      G.boss
        ? won
          ? `のこり ハート ${G.boss.hearts}`
          : `${cpu.name}の HP のこり ${G.boss.hp}`
        : `${me.name} ${m.games.me} - ${m.games.cpu} ${cpu.name}`
    }`;
  record[won ? 'wins' : 'losses'] = (record[won ? 'wins' : 'losses'] || 0) + 1;
  // ずかんに出す記録。キャラごとの勝ち負けと、コートごとの勝ち数
  record.chars = record.chars || {};
  const cr = (record.chars[me.key] = record.chars[me.key] || { w: 0, l: 0 });
  cr[won ? 'w' : 'l']++;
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
  const survBoss = !!play.surv?.next?.boss;
  // コインの計算に渡す、遊んだモードと結果
  const coinRun = play.tower
    ? { mode: 'tower', floor: play.tower.floor, boss: !!play.tower.boss, final: !!play.tower.final }
    : play.cup
      ? { mode: 'cup', final: play.cup.round === ROUNDS.length - 1, champ: cupFinal }
      : play.surv
        ? { mode: 'surv', boss: survBoss }
        : { mode: 'free' };
  // へんしんチケットは、試合が1つ終わったら使ったことになり、もう返さない
  for (const t of [play.tower && play.towerTicket, play.cup?.tk, play.surv?.tk]) spendTicket(t);
  const tw = play.tower ? towerResult(won) : play.cup ? cupResult(won) : play.surv ? survResult(won) : '';
  showNaviPraise(won);
  overNews(won);
  const coins0 = record.coins || 0;
  // happen はハプニングのある試合だったか、mult はゴールドに変身しているときのコインの倍率
  showCoins([
    ...matchCoins(COINS, { ...coinRun, won, happen: G.hapPlayed, mult: CONFIG.variants[me.variant]?.me?.coins || 1 }),
    ...extraCoins(COINS, freshTiers(trophies0), found.length),
  ]);
  $('overUnlock').innerHTML = tw + comboNews(found) + trophyNews(trophies0) + gearNews() + capsuleNews(coins0);
  // ボタンの文字。タワーは、勝つと次の階へ進み、負けるともう一度同じ階に挑戦できる
  play.won = won;
  $('againBtn').textContent =
    play.tower && won
      ? play.tower.final
        ? 'タワーへ'
        : '次の 階へ'
      : play.cup
        ? won && !play.cup.done
          ? '次の しあいへ'
          : 'トーナメントへ'
        : play.surv
          ? play.surv.over
            ? 'サバイバルへ'
            : '次の しあいへ'
          : 'もう一度';
  $('menuBtn').textContent = play.tower && !won ? 'タワーへ' : 'メニューへ';
  // 優勝したときとボスに勝ったときは、紙ふぶきを3回出す
  if (won && (play.tower?.final || cupFinal || G.boss || survBoss)) {
    for (let i = 0; i < 3; i++) {
      setTimeout(
        () => {
          if (G.phase === 'over') fx.burst(new THREE.Vector3(me.pos.x, 2.8, me.pos.z), CONFIG.cutin.confetti, 0.8);
        },
        500 + i * 700,
      );
    }
  }
  screens.go('over');
  $('shotBtns').style.display = 'none';
  sfx.bgm(won ? 'victory' : null); // 負けたら BGM を止める
}

export function initResultScreen() {
  $('againBtn').addEventListener('click', () => {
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
    if (play.won) {
      sfx.bgm('menu');
      screens.go('tower', { climb: !play.tower.final, champion: !!play.tower.final });
    } else startTower();
  });
  $('menuBtn').addEventListener('click', () => {
    hideNews();
    sfx.bgm('menu');
    screens.go(
      play.practice === 'tut' ? 'menu' : play.practice ? 'practice' : play.tower && !play.won ? 'tower' : 'menu',
    );
  });
}
