// サバイバル（勝ちぬき戦）。画面と、相手の決め方・ハートの増減
//
// 1ゲームの試合を続け、負けるとハートが1つ減り、0 になったら終わる。勝つほど CPU が強くなる。
// boss.every 人ごとにボスが出て、勝つとハートがもどる。数字は CONFIG.survival。
// 保存するのは最高記録（record.survBest）だけ。途中でページを閉じると最初からになる。
import { CONFIG } from '../config.js';
import { CHARACTERS } from '../characters.js';
import { initSound, sfx } from '../sound.js';
import { COURTS, WEATHERS, towerLevel, pickWeathers, weatherFor } from '../stages.js';
import { icon } from '../icons.js';
import { HAPPENINGS, happenFor } from '../happenings.js';
import { cpuGear } from '../gears.js';
import { rouletteTimes } from '../roulette-times.js';
import { pick } from '../util.js';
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

// いま挑戦しているサバイバル（newSurvRun で作る）。まだ始めていなければ null
//   next    次の試合（survPickNext の戻り値）。ルーレットで決まるまで null
//   bag     まだ対戦していないキャラ
//   newBest この挑戦で最高記録を更新したか
//   fx      ハートの動き（'lost' か 'gain'）。1回見せたら null にもどす
//   tk      使っているへんしんチケット
export let survRun = null;
export function setSurvRun(run) {
  survRun = run;
}
// ルーレットが回っているか
let survSpinning = false;
// 読みこみ中のコートの数
let survLoading = 0;
export const survBest = () => record.survBest || 0;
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
// 次の試合の相手・コート・天気を決める。相手は、全員と対戦するまで同じキャラを出さない
// 最初の calm 試合は、ハプニング天気もハプニングも出さない
export function survPickNext(run) {
  const n = run.wins + 1;
  const { every, variants } = SURVIVAL.boss;
  const boss = n % every === 0;
  if (!run.bag.length) run.bag = shuffle(ROSTER.filter((k) => k !== run.me));
  const weathers = pickWeathers().filter((w) => n > SURVIVAL.calm || !WEATHERS[w].happen);
  const court = pick(Object.keys(COURTS));
  // ハプニングは、ときどき起きる。ボスの試合では起きない
  const happen = !boss && n > SURVIVAL.calm && Math.random() < HAPPEN.surv ? happenFor(court) : null;
  const cpu = run.bag.pop();
  // 相手のギア（0 なし、1 ラケット、2 ラケットとくつ）
  const gear = cpuGear(cpu, boss || n >= SURVIVAL.gear.shoes ? 2 : n >= SURVIVAL.gear.racket ? 1 : 0);
  return {
    n,
    cpu,
    gear,
    boss,
    variant: boss ? variants[(n / every - 1) % variants.length] : null,
    court,
    weather: weatherFor(court, pick(weathers)),
    happen,
  };
}

// 並びをまぜる。list を直接変えて返す
function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

// CPU の強さ。1人勝つごとに上がり、上限で止まる。ボスは少し強くする
export const survCpuLevel = (nx) => {
  const [first, step, max] = SURVIVAL.level;
  const level = Math.min(max, first + step * (nx.n - 1)) + (nx.boss ? SURVIVAL.boss.level : 0);
  return { ...towerLevel(level), label: `${nx.n}人目`, vs: nx.boss ? 'サバイバル ボス' : `サバイバル ${nx.n}人目` };
};
// 次の相手のカード。decoy は、ルーレットの途中で見せる仮の相手
function paintSurvNext(decoy = null) {
  const nx = decoy || survRun?.next;
  const el = $('survNext');
  if (!nx) {
    el.className = '';
    el.innerHTML = `<i class="q">？</i><b>？？？</b><div class="sp"><span>コート ？</span><span>天気 ？</span></div>`;
    return;
  }
  const look = nx.variant ? CONFIG.variants[nx.variant] : null; // ボスの姿
  const weather = WEATHERS[nx.weather];
  const happening = HAPPENINGS[nx.happen];
  if (!decoy) preloadGear(nx.gear);
  el.className = decoy ? 'spin' : nx.boss ? 'boss' : '';
  el.innerHTML =
    `<img src="${portraits[nx.cpu]?.face || ''}" alt="" class="${look ? `v-${nx.variant}` : ''}">` +
    `<b>${nx.n}人目：${look ? look.name : ''}${CHARACTERS[nx.cpu].name}</b>` +
    `<div class="sp"><span>${COURTS[nx.court].name}</span><span>${icon(weather.icon)} ${weather.name}</span>` +
    `${look ? `<span>${icon('crown')} ボス</span>` : ''}` +
    `${happening ? `<span class="hap">${icon(happening.icon)} ${happening.name}</span>` : ''}` +
    `${nx.gear ? `<span class="gr">${gearChips(nx.gear, true)}</span>` : ''}</div>`;
}

function paintSurvGo() {
  $('survGo').classList.toggle('wait', survSpinning || survLoading > 0);
  $('survGo').textContent = goLabel();
}

function goLabel() {
  if (survSpinning) return 'ルーレット…';
  if (survLoading) return 'じゅんび中…';
  if (!survRun) return 'スタート！';
  if (survRun.over) return 'もう一度 ちょうせん！';
  return survRun.next ? 'しあい スタート！' : '次の 相手を きめる！';
}

function paintSurv() {
  const run = survRun;
  const live = !!run && !run.over;
  $('survBest').textContent = survBest() ? `ベスト ${survBest()}人` : '';
  paintHearts(run);
  $('survWins').innerHTML = `${run ? run.wins : 0}人<small>勝ちぬき</small>`;
  $('survPick').style.display = live ? 'none' : '';
  $('survQuit').style.display = live && (run.wins > 0 || run.hearts < SURVIVAL.hearts) ? '' : 'none';
  $('survMe').innerHTML = meButtons();
  paintSurvNext();
  $('survNext').style.display = $('survNextL').style.display = run?.over ? 'none' : '';
  $('survMsg').innerHTML = survMessage(run);
  paintSurvGo();
}

// 残りのハート。減ったハートと増えたハートには、動きをつける
function paintHearts(run) {
  const hearts = run ? run.hearts : SURVIVAL.hearts;
  const heart = (i) => {
    let motion = '';
    if (run?.fx === 'lost' && i === hearts) motion = ' lost';
    if (run?.fx === 'gain' && i === hearts - 1) motion = ' gain';
    return `<i class="${i < hearts ? 'on' : ''}${motion}">♥</i>`;
  };
  $('survHearts').innerHTML = Array.from({ length: SURVIVAL.hearts }, (_, i) => heart(i)).join('');
}

// 相手のカードの下に出す文
function survMessage(run) {
  if (!run) {
    return `ハートが なくなるまで、何人 勝ちぬけるかな？<small>1ゲームずつ。${SURVIVAL.boss.every}人ごとに ボスが 来るよ</small>`;
  }
  if (run.over) {
    return `おしまい！ ${run.wins}人 勝ちぬき${run.newBest ? '　ベスト きろく！' : ''}<small>もう一度 ちょうせん してみよう</small>`;
  }
  if (run.next?.boss) return 'ボスが 来た！ 勝つと ハートが 1つ もどる';
  if (run.next?.happen) return `ハプニング！ 勝つと コイン ＋${COINS.happen}`;
  return '';
}

// 次の試合のコートと天気を読みこむ。終わるまで、スタートのボタンは待ちの表示になる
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

// 次の相手・コート・天気のルーレット。結果は回す前に決めておき、途中はランダムな相手を見せる
export function survSpin() {
  const run = survRun;
  if (!run || run.over || run.next || survSpinning) return;
  initSound();
  const next = survPickNext(run);
  const { steps } = SURVIVAL.spin;
  const times = rouletteTimes(SURVIVAL.spin, steps);
  const startedAt = performance.now();
  let k = 0;
  survSpinning = true;
  paintSurv();
  const step = () => {
    if (screens.current !== 'surv' || survRun !== run) {
      // 途中でほかの画面へ移ったら、相手を bag にもどしてやめる。画面にもどると、もう一度回る
      survSpinning = false;
      run.bag.push(next.cpu);
      return;
    }
    const now = (performance.now() - startedAt) / 1000;
    const before = k;
    while (k < steps && times[k] <= now) k++;
    if (k >= steps) {
      landSpin(run, next);
      return;
    }
    if (k !== before) {
      paintSurvNext(randomDecoy(run, next));
      sfx.tick();
    }
    setTimeout(step, Math.max(0, times[k] - now) * 1000);
  };
  step();
}

// ルーレットの途中で見せる仮の相手
function randomDecoy(run, next) {
  const court = pick(Object.keys(COURTS));
  return {
    n: next.n,
    cpu: pick(ROSTER.filter((k) => k !== run.me)),
    court,
    weather: weatherFor(court, pick(pickWeathers())),
    // ハプニングが起きない試合では、ハプニングの欄を出さない
    happen: next.happen ? happenFor(court) : null,
  };
}

// ルーレットを止めて、決まった相手を見せる
function landSpin(run, next) {
  survSpinning = false;
  run.next = next;
  paintSurv();
  $('survNext').classList.add('land');
  if (next.boss || next.happen) sfx.charge();
  else sfx.chance();
  loadSurvStage();
}

export function enterSurv(params = {}) {
  if (G.match || G.phase !== 'title') clearCourt();
  paintShowcase();
  const run = survRun;
  paintSurv();
  if (run) run.fx = null; // ハートの動きは1回だけ見せる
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
  } else if (run?.next && !run.over) loadSurvStage(); // ほかの画面で変わったコートをもどす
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

// 試合の結果を反映し、結果の画面に出す HTML を返す
export function survResult(won) {
  const run = play.surv;
  const { boss } = run.next;
  run.next = null;
  if (won) {
    run.wins++;
    const heal = boss ? Math.min(SURVIVAL.boss.heal, SURVIVAL.hearts - run.hearts) : 0;
    run.hearts += heal;
    run.fx = heal ? 'gain' : null;
    if (run.wins > survBest()) {
      // 最高記録は、途中でやめても残るように、更新したらすぐ保存する
      record.survBest = run.wins;
      saveRecord();
      run.newBest = true;
    }
    return `<span class="tw">▲ ${run.wins}人 勝ちぬき！</span>${heal ? '<small>ボスに 勝った！ ハートが 1つ もどったよ</small>' : ''}`;
  }
  run.hearts--;
  run.fx = 'lost';
  if (run.hearts > 0) return `<small>ハートが へった… のこり ${run.hearts}つ</small>`;
  run.over = true;
  let best = survBest() ? `<small>ベストは ${survBest()}人</small>` : '';
  if (run.newBest) best = '<small>ベスト きろく！ おめでとう！</small>';
  return `サバイバル おしまい！ ${run.wins}人 勝ちぬき${best}`;
}

// スタートのボタン。挑戦を始める、次の相手を決める、試合を始める、の3つを兼ねる
async function tapGo() {
  if (screens.current !== 'surv' || survSpinning) return;
  if (!survRun || survRun.over) {
    // へんしんチケットは、この挑戦が終わるまで効く
    const tk = holdTicket();
    survRun = newSurvRun(tk ? tk.k : sel.me);
    survRun.tk = tk;
    survSpin();
    return;
  }
  if (!survRun.next) {
    survSpin();
    return;
  }
  await stage.ready;
  if (screens.current === 'surv' && !survSpinning && survRun?.next) startSurv();
}

export function initSurvivalScreen() {
  $('survMe').onclick = (e) => {
    if (survSpinning) return;
    const p = pickMe(e);
    if (!p) return;
    // 終わった挑戦の結果を消す。次は、選んだキャラで最初から始まる
    if (p !== 'ui' && survRun?.over) survRun = null;
    paintSurv();
  };
  $('survQuit').onclick = () => {
    if (survSpinning) return;
    returnTicket(survRun?.tk);
    survRun = null;
    paintSurv();
  };
  $('survGo').addEventListener('click', tapGo);
}
