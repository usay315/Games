// トーナメントの画面。8人・3試合で、カップは3つ。試合が終わるたびにこの画面へもどり、勝ち上がりを見せる。
// 優勝の回数は record.cups に保存する。途中のトーナメントは保存しないので、ページを閉じると最初からになる
import { CONFIG } from '../config.js';
import { CHARACTERS } from '../characters.js';
import { sfx } from '../sound.js';
import { COURTS, WEATHERS, towerLevel, CUPS, ROUNDS } from '../stages.js';
import { newRun, opponentOf, roundOf, playResult, bracketSVG } from '../tournament.js';
import { icon } from '../icons.js';
import { cpuGear } from '../gears.js';
import { $ } from '../dom.js';
import { record, saveRecord, profile } from '../game/profile.js';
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

// 今のトーナメント（js/tournament.js の newRun が作る）。終わっても、次を選ぶまでは残して優勝した人を見せる
export let cupRun = null;
export function setCupRun(run) {
  cupRun = run;
}
let cupSel = null; // 選んでいるカップの id
// 読みこみ中のコートの数。0 になるまで、ボタンに「じゅんび中…」と出す
let cupLoading = 0;
// 組み合わせを決める動きの途中なら 1
let cupAnim = 0;
export const cupOf = (id) => CUPS.find((c) => c.id === id) || CUPS[0];
export const cupWins = (id) => record.cups?.[id] || 0;
export const cupOpen = (c) => profile.unlockAll || !c.need || cupWins(c.need) > 0;
const cupFaces = (k) => portraits[k]?.face || '';
const FORMAT_SHORT = { game1: '1ゲーム', game3: '3ゲーム先取', set1: '1セット' };
function paintCupGo() {
  const run = cupRun;
  const live = run && !run.done;
  $('cupGo').classList.toggle('wait', cupLoading > 0 || cupAnim > 0);
  $('cupGo').textContent = cupAnim
    ? '組み合わせ…'
    : cupLoading
      ? 'じゅんび中…'
      : live
        ? 'しあい スタート！'
        : run
          ? 'もう一度！'
          : 'スタート！';
}

function paintCup() {
  const run = cupRun;
  const live = !!run && !run.done;
  const cup = cupOf(run ? run.cup : cupSel);
  $('cupBracket').innerHTML = bracketSVG(run, { face: cupFaces, me: run ? run.me : sel.me, cup });
  // 変わった所を強調するのは1回だけ
  if (run) run.fresh = [];
  $('cupPick').style.display = live ? 'none' : '';
  $('cupNext').style.display = live ? '' : 'none';
  $('cupQuit').style.display = live ? '' : 'none';
  $('cupCups').innerHTML = CUPS.map((c) => {
    const open = cupOpen(c);
    const n = cupWins(c.id);
    return (
      `<button class="cupT${c.id === cupSel ? ' on' : ''}${open ? '' : ' lock'}" data-cup="${c.id}" style="--cc:${c.color}"><i>${icon(open ? c.icon : 'lock')}</i><b>${c.name.replace('カップ', '<wbr>カップ')}</b>` +
      `<small>${open ? `${COURTS[c.court].name}・${WEATHERS[c.weather].name}${n ? `　${icon(c.icon)}×${n}` : ''}` : `${cupOf(c.need).name.replace('カップ', '')}で ゆうしょう したら`}</small></button>`
    );
  }).join('');
  $('cupMe').innerHTML = meButtons();
  if (live) {
    const k = opponentOf(run);
    const R = roundOf(run);
    const g = cupGear(run);
    preloadGear(g);
    $('cupNext').innerHTML =
      `<div class="pickLabel">次の 相手（${R.name}）</div><div class="cn"><img src="${cupFaces(k)}" alt=""><div><b>${CHARACTERS[k].name}</b><small>${FORMAT_SHORT[R.format]}</small>${g ? `<small class="gchs">${gearChips(g, true)}</small>` : ''}</div></div>`;
  }
  $('cupMsg').innerHTML = !run
    ? ''
    : run.champ === run.me
      ? `${icon(cup.icon)} あなたの ゆうしょう！`
      : run.done
        ? `${CHARACTERS[run.champ].name}の ゆうしょう`
        : '';
  paintCupGo();
}

// カップのコートと天気を読む
function loadCupStage() {
  const c = cupOf(cupRun && !cupRun.done ? cupRun.cup : cupSel);
  cupLoading++;
  stage.set({ court: c.court, weather: c.weather }).finally(() => {
    cupLoading--;
    if (screens.current === 'cup') paintCupGo();
  });
}

export function enterCup(params = {}) {
  if (G.match || G.phase !== 'title') clearCourt();
  paintShowcase();
  const open = CUPS.filter(cupOpen);
  // まだ優勝していないカップを選んでおく。すべて優勝していれば、最後のカップにする
  if (!cupSel || !cupOpen(cupOf(cupSel))) cupSel = (open.find((c) => !cupWins(c.id)) || open.at(-1)).id;
  loadCupStage();
  paintCup();
  if (params.after === 'win') {
    setTimeout(() => {
      if (screens.current === 'cup') sfx.towerUp();
    }, 250);
  }
  if (params.after === 'champ') {
    sfx.charge();
    toast(`${cupOf(cupRun.cup).name} ゆうしょう！ おめでとう！`, cupOf(cupRun.cup).icon);
  }
}

// 組み合わせを決める。結果は先に決まっていて、CONFIG.tournament.shuffle 秒のあいだ、相手の顔を入れかえて見せる
function drawCup() {
  const tk = holdTicket();
  // へんしんチケットを使うと、このトーナメントが終わるまで、そのキャラで戦う
  const meKey = tk ? tk.k : sel.me;
  const pool = ROSTER.filter((k) => k !== meKey); // なかまでないキャラも出る
  cupRun = newRun(cupSel, meKey, pool);
  cupRun.tk = tk;
  cupAnim = 1;
  paintCupGo();
  $('cupPick').style.display = 'none';
  const fake = { ...cupRun, list: [cupRun.list[0].slice()], fresh: [] };
  const cup = cupOf(cupSel);
  const t0 = performance.now();
  let n = 0;
  const step = () => {
    if (screens.current !== 'cup') {
      cupAnim = 0;
      return;
    }
    if (performance.now() - t0 < CONFIG.tournament.shuffle * 1000) {
      for (let i = 1; i < 8; i++) fake.list[0][i] = pool[Math.floor(Math.random() * pool.length)];
      $('cupBracket').innerHTML = bracketSVG(fake, { face: cupFaces, me: sel.me, cup });
      if (n++ % 2 === 0) sfx.tap();
      setTimeout(step, 90);
      return;
    }
    cupAnim = 0;
    cupRun.fresh = cupRun.list[0].map((_, i) => `0:${i}`);
    sfx.chance();
    paintCup();
  };
  step();
}

// 次の相手のギア。カップと回ごとに決まった枠の数だけ、そのキャラに似合うギアを付ける
const cupGear = (run) => cpuGear(opponentOf(run), cupOf(run.cup).gear?.[run.round] || 0);
export function startCup() {
  const run = cupRun;
  const cup = cupOf(run.cup);
  const r = run.round;
  const R = ROUNDS[r];
  const lv = { ...towerLevel(cup.levels[r]), label: R.name, vs: `${cup.name} ${R.name}` };
  startMatch(R.format, {
    cup: run,
    me: run.me,
    meVariant: run.tk?.v,
    cpu: opponentOf(run),
    lv,
    cpuGear: cupGear(run),
    bgm: r === ROUNDS.length - 1 ? 'boss' : null,
  });
}

// 試合の結果を反映して、結果画面に出す HTML を返す。ほかの試合の勝敗も決め、優勝したら record.cups に数える
export function cupResult(won) {
  const run = play.cup;
  const cup = cupOf(run.cup);
  playResult(run, won);
  if (run.champ === run.me) {
    record.cups = record.cups || {};
    record.cups[cup.id] = (record.cups[cup.id] || 0) + 1;
    saveRecord();
    const nx = CUPS.find((c) => c.need === cup.id);
    return `${icon(cup.icon)} ${cup.name} ゆうしょう！<small>${nx && record.cups[cup.id] === 1 ? `${nx.name}が 遊べるように なったよ` : 'おめでとう！'}</small>`;
  }
  if (won) return `<span class="tw">▲ 次は ${roundOf(run).name}！</span>`;
  return `<small>トーナメントは ここまで。${CHARACTERS[run.champ].name}が ゆうしょう したよ</small>`;
}

// 画面をはなれたら、組み合わせを決める動きを止める
export function stopCupAnim() {
  cupAnim = 0;
}

export function initCupScreen() {
  $('cupCups').onclick = (e) => {
    const b = e.target.closest('[data-cup]');
    if (!b || cupAnim) return;
    const c = cupOf(b.dataset.cup);
    if (!cupOpen(c)) {
      toast(`${cupOf(c.need).name}で ゆうしょう すると 遊べるよ！`);
      return;
    }
    cupSel = c.id;
    // 前の結果を消して、新しいカップの表にする
    if (cupRun?.done) cupRun = null;
    loadCupStage();
    paintCup();
  };
  $('cupMe').onclick = (e) => {
    if (cupAnim) return;
    const p = pickMe(e);
    if (!p) return;
    if (p !== 'ui' && cupRun?.done) cupRun = null;
    paintCup();
  };
  $('cupQuit').onclick = () => {
    if (!cupAnim) {
      // 1試合も終わっていなければ、へんしんチケットを返す
      returnTicket(cupRun?.tk);
      cupRun = null;
      paintCup();
    }
  };
  $('cupGo').addEventListener('click', async () => {
    if (screens.current !== 'cup' || cupAnim) return;
    if (!cupRun || cupRun.done) {
      drawCup();
      return;
    }
    await stage.ready;
    if (screens.current === 'cup' && !cupAnim) startCup();
  });
}
