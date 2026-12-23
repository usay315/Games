// サバイバル（勝ちぬき戦）
import { CONFIG } from '../config.js';
import { CHARACTERS } from '../characters.js';
import { initSound, sfx } from '../sound.js';
import { COURTS, WEATHERS, towerLevel, pickWeathers, weatherFor } from '../stages.js';
import { icon } from '../icons.js';
import { HAPPENINGS, happenFor } from '../happenings.js';
import { cpuGear } from '../gears.js';
import { $ } from '../dom.js';
import { record, saveRecord } from '../game/profile.js';
import { ROSTER, portraits } from '../game/roster.js';
import { stage } from '../game/scene-setup.js';
import { sel } from '../game/selection.js';
import { startMatch } from '../game/start-match.js';
import { G, play } from '../game/state.js';
import { gearChips, preloadGear } from './gear-popup.js';
import { toast } from './hud.js';
import { meButtons, pickMe, holdTicket, returnTicket } from './me-picker.js';
import { paintShowcase } from './menu-tour.js';
import { screens, clearCourt } from './screen-flow.js';

const HAPPEN = CONFIG.happen;
const COINS = CONFIG.coins;
const SURVIVAL = CONFIG.survival;

// 画面（'surv'）：ハート・勝ちぬいた 数・次の 相手（ルーレットで きまる）・自分の キャラ・「スタート」。しあいの あとは いつも ここへ もどる
// ・1ゲームの しあいを つづける。負けると ハートが 1つ へる。0に なったら おしまい。つよさは 勝つほど 上がる（towerLevel）
// ・次の 相手は まだ 会っていない キャラから じゅんに（ぜんいんと 会ったら また さいしょから）。コート・天気は くじ（さいしょの calm しあいは ハプニング天気なし）
// ・5人目・10人目…は ボス（ゴールド・ダーク。らんにゅうの 演出）。勝つと ハートが 1つ もどる
// ・ベスト（勝ちぬいた 数）は record.survBest。とちゅうの サバイバルは メモリだけ（ページを とじると さいしょから）
// ・しあいを やめた（quit）ときは、同じ 相手・コート・天気の まま ここへ もどる（ハートは へらない）
export let survRun = null; // { me, wins, hearts, next（次の 相手：{ n, cpu, variant, boss, court, weather }）, bag（まだ 会っていない キャラ）, over, newBest, fx（ハートの うごき：'lost'・'gain'） }
export function setSurvRun(run) {
  survRun = run;
}
let survSpinning = 0;
let survLoading = 0;
export const survBest = () => record.survBest || 0;
export const pickOne = (a) => a[Math.floor(Math.random() * a.length)];
const newSurvRun = (me) => ({
  me,
  wins: 0,
  hearts: SURVIVAL.hearts,
  next: null,
  bag: [],
  over: false,
  newBest: false,
  fx: null,
});
export function survPickNext(run) {
  const n = run.wins + 1;
  const B = SURVIVAL.boss;
  const boss = n % B.every === 0;
  if (!run.bag.length) {
    run.bag = ROSTER.filter((k) => k !== run.me);
    for (let i = run.bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [run.bag[i], run.bag[j]] = [run.bag[j], run.bag[i]];
    }
  }
  const weathers = pickWeathers().filter((w) => n > SURVIVAL.calm || !WEATHERS[w].happen);
  const court = pickOne(Object.keys(COURTS));
  const happen = !boss && n > SURVIVAL.calm && Math.random() < HAPPEN.surv ? happenFor(court) : null; // イベント球：ときどき 4つめの 枠（ボスの しあいは なし）
  const cpu = run.bag.pop();
  const gear = cpuGear(cpu, boss || n >= SURVIVAL.gear.shoes ? 2 : n >= SURVIVAL.gear.racket ? 1 : 0); // 相手の ギア（G-2b）
  return {
    n,
    cpu,
    gear,
    boss,
    variant: boss ? B.variants[(n / B.every - 1) % B.variants.length] : null,
    court,
    weather: weatherFor(court, pickOne(weathers)),
    happen,
  }; // うちゅうの 天気は うちゅう
}

// CPU の つよさ：はじめ → 1人 勝つごとに ふえる（いちばん 上まで）。ボスは すこし つよい
export const survCpuLevel = (nx) => {
  const L = SURVIVAL.level;
  const x = Math.min(L[2], L[0] + L[1] * (nx.n - 1)) + (nx.boss ? SURVIVAL.boss.level : 0);
  return { ...towerLevel(x), label: `${nx.n}人目`, vs: nx.boss ? 'サバイバル ボス' : `サバイバル ${nx.n}人目` };
};
function paintSurvNext(fake = null) {
  const nx = fake || survRun?.next;
  const el = $('survNext');
  if (!nx) {
    el.className = '';
    el.innerHTML = `<i class="q">？</i><b>？？？</b><div class="sp"><span>コート ？</span><span>天気 ？</span></div>`;
    return;
  }
  const V = !fake && CONFIG.variants[nx.variant];
  const c = CHARACTERS[nx.cpu];
  const W = WEATHERS[nx.weather];
  if (!fake) preloadGear(nx.gear);
  el.className = fake ? 'spin' : nx.boss ? 'boss' : '';
  el.innerHTML =
    `<img src="${portraits[nx.cpu]?.face || ''}" alt="" class="${V ? `v-${nx.variant}` : ''}">` +
    `<b>${nx.n}人目：${V ? `${V.name}${c.name}` : c.name}</b>` +
    `<div class="sp"><span>${COURTS[nx.court].name}</span><span>${icon(W.icon)} ${W.name}</span>${V ? `<span>${icon('crown')} ボス</span>` : ''}${nx.happen ? `<span class="hap">${icon(HAPPENINGS[nx.happen].icon)} ${HAPPENINGS[nx.happen].name}</span>` : ''}` +
    `${!fake && nx.gear ? `<span class="gr">${gearChips(nx.gear, true)}</span>` : ''}</div>`;
}

function paintSurvGo() {
  const run = survRun;
  const live = !!run && !run.over;
  $('survGo').classList.toggle('wait', survSpinning > 0 || survLoading > 0);
  $('survGo').textContent = survSpinning
    ? 'ルーレット…'
    : survLoading
      ? 'じゅんび中…'
      : live
        ? run.next
          ? 'しあい スタート！'
          : '次の 相手を きめる！'
        : run
          ? 'もう一度 ちょうせん！'
          : 'スタート！';
}

function paintSurv() {
  const run = survRun;
  const live = !!run && !run.over;
  const S = SURVIVAL;
  $('survBest').textContent = survBest() ? `ベスト ${survBest()}人` : '';
  const hearts = run ? run.hearts : S.hearts;
  $('survHearts').innerHTML = Array.from(
    { length: S.hearts },
    (_, i) =>
      `<i class="${i < hearts ? 'on' : ''}${run?.fx === 'lost' && i === hearts ? ' lost' : run?.fx === 'gain' && i === hearts - 1 ? ' gain' : ''}">♥</i>`,
  ).join('');
  $('survWins').innerHTML = `${run ? run.wins : 0}人<small>勝ちぬき</small>`;
  $('survPick').style.display = live ? 'none' : '';
  $('survQuit').style.display = live && (run.wins > 0 || run.hearts < S.hearts) ? '' : 'none';
  $('survMe').innerHTML = meButtons();
  paintSurvNext();
  $('survNext').style.display = $('survNextL').style.display = run?.over ? 'none' : ''; // おしまい：次の 相手は 出さない
  $('survMsg').innerHTML = !run
    ? `ハートが なくなるまで、何人 勝ちぬけるかな？<small>1ゲームずつ。${SURVIVAL.boss.every}人ごとに ボスが 来るよ</small>`
    : run.over
      ? `おしまい！ ${run.wins}人 勝ちぬき${run.newBest ? '　ベスト きろく！' : ''}<small>もう一度 ちょうせん してみよう</small>`
      : run.next?.boss
        ? 'ボスが 来た！ 勝つと ハートが 1つ もどる'
        : run.next?.happen
          ? `ハプニング！ 勝つと コイン ＋${COINS.happen}`
          : '';
  paintSurvGo();
}

// その しあいの コート・天気を 読む（読みおわるまで しあいは はじめない）
function loadSurvStage() {
  const nx = survRun?.next;
  if (!nx) return;
  survLoading++;
  paintSurvGo();
  stage.set({ court: nx.court, weather: nx.weather }).finally(() => {
    survLoading--;
    if (screens.current === 'surv') paintSurvGo();
  });
}

// 次の 相手・コート・天気の ルーレット（顔・コート・天気が くるくる かわって、だんだん ゆっくり → きまる）
export function survSpin() {
  const run = survRun;
  if (!run || run.over || run.next || survSpinning) return;
  initSound();
  const nx = survPickNext(run);
  const R = SURVIVAL.spin;
  const pool = ROSTER.filter((k) => k !== run.me);
  const courts = Object.keys(COURTS);
  const weathers = pickWeathers();
  const at = [0]; // k 回めに かわる 時刻（秒）。重い 端末で おくれても time 秒で きまるように 時計で きめる
  for (let k = 1; k <= R.steps; k++) at.push(at[k - 1] + R.first + (R.last - R.first) * (k / R.steps) ** 2);
  const scale = R.time / at[R.steps];
  const t0 = performance.now();
  let k = 0;
  survSpinning = 1;
  paintSurv();
  const step = () => {
    if (screens.current !== 'surv' || survRun !== run) {
      survSpinning = 0;
      run.bag.push(nx.cpu);
      return;
    } // とちゅうで ほかの 画面へ：もどったら もう一度
    const now = (performance.now() - t0) / 1000;
    const k0 = k;
    while (k < R.steps && at[k] * scale <= now) k++;
    if (k < R.steps) {
      if (k !== k0) {
        const c = pickOne(courts);
        paintSurvNext({
          n: nx.n,
          cpu: pickOne(pool),
          court: c,
          weather: weatherFor(c, pickOne(weathers)),
          happen: nx.happen ? happenFor(c) : null,
        });
        sfx.tick();
      } // ハプニングの 枠は、ある ときだけ 回る
      setTimeout(step, Math.max(0, at[k] * scale - now) * 1000);
      return;
    }
    survSpinning = 0;
    run.next = nx;
    paintSurv();
    $('survNext').classList.add('land');
    if (nx.boss || nx.happen) sfx.charge();
    else sfx.chance();
    loadSurvStage();
  };
  step();
}

export function enterSurv(params = {}) {
  if (G.match || G.phase !== 'title') clearCourt();
  paintShowcase();
  const run = survRun;
  paintSurv();
  if (run) run.fx = null; // ハートの うごきは 1回だけ
  if (params.after === 'win') {
    setTimeout(() => {
      if (screens.current === 'surv') sfx.towerUp();
    }, 250);
    $('survWins').classList.add('up');
  }
  if (params.after === 'over' && run?.newBest) {
    sfx.charge();
    toast(`ベスト きろく！ ${run.wins}人 勝ちぬき！`, 'medal');
  }
  if (run && !run.over && !run.next) {
    setTimeout(
      () => {
        if (screens.current === 'surv' && survRun === run) survSpin();
      },
      params.after ? 1000 : 350,
    );
  } // 次の 相手を きめる
  else if (run?.next && !run.over) loadSurvStage(); // その コート・天気に もどす（ほかの 画面で かわったかも）
}

export function startSurv() {
  const run = survRun;
  const nx = run.next;
  startMatch(SURVIVAL.format, {
    surv: run,
    me: run.me,
    meVariant: run.tk?.v,
    cpu: nx.cpu,
    variant: nx.variant,
    lv: survCpuLevel(nx),
    cpuGear: nx.gear,
    bgm: nx.boss ? 'boss' : null,
    warn: nx.boss,
    happen: nx.happen,
  });
}

// 試合のあと（showOver）：勝ちぬいた 数・ハート・ベスト
export function survResult(won) {
  const run = play.surv;
  const nx = run.next;
  const S = SURVIVAL;
  run.next = null;
  if (won) {
    run.wins++;
    const heal = nx.boss ? Math.min(S.boss.heal, S.hearts - run.hearts) : 0;
    run.hearts += heal;
    run.fx = heal ? 'gain' : null;
    if (run.wins > survBest()) {
      record.survBest = run.wins;
      saveRecord();
      run.newBest = true;
    } // ベストは とちゅうでも 覚える
    return `<span class="tw">▲ ${run.wins}人 勝ちぬき！</span>${heal ? '<small>ボスに 勝った！ ハートが 1つ もどったよ</small>' : ''}`;
  }
  run.hearts--;
  run.fx = 'lost';
  if (run.hearts > 0) return `<small>ハートが へった… のこり ${run.hearts}つ</small>`;
  run.over = true;
  return `サバイバル おしまい！ ${run.wins}人 勝ちぬき${run.newBest ? '<small>ベスト きろく！ おめでとう！</small>' : survBest() ? `<small>ベストは ${survBest()}人</small>` : ''}`;
}

export function initSurvivalScreen() {
  $('survMe').onclick = (e) => {
    if (survSpinning) return;
    const p = pickMe(e);
    if (!p) return;
    if (p !== 'ui' && survRun?.over) survRun = null; // まえの けっかは けして、あたらしい キャラで
    paintSurv();
  };
  $('survQuit').onclick = () => {
    if (!survSpinning) {
      returnTicket(survRun?.tk);
      survRun = null;
      paintSurv();
    }
  };
  $('survGo').addEventListener('click', async () => {
    if (screens.current !== 'surv' || survSpinning) return;
    if (!survRun || survRun.over) {
      const tk = holdTicket();
      survRun = newSurvRun(tk ? tk.k : sel.me);
      survRun.tk = tk;
      survSpin();
      return;
    } // へんしんチケット：この サバイバルの あいだ ずっと
    if (!survRun.next) {
      survSpin();
      return;
    }
    await stage.ready;
    if (screens.current === 'surv' && !survSpinning && survRun?.next) startSurv();
  });
}
