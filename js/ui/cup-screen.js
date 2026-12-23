// トーナメントの画面。8人・3試合で、カップは3つ。試合が終わるたびにこの画面へもどり、勝ち上がりを見せる。
// 優勝の回数は record.cups に保存する。途中のトーナメントは保存しないので、ページを閉じると最初からになる
import { CONFIG } from '../config.js';
import { CHARACTERS } from '../characters.js';
import { sfx } from '../sound.js';
import { COURTS, WEATHERS, towerLevel, CUPS, ROUNDS } from '../stages.js';
import { FORMATS } from '../match.js';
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
import { faceImg } from './char-select.js';
import { gearChips, preloadGear } from './gear-popup.js';
import { toast } from './hud.js';
import { chosenChar, meButtons, pickMe, holdTicket, returnTicket } from './me-picker.js';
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
// 組み合わせを決める動きの途中か
let isDrawing = false;
export const cupOf = (id) => CUPS.find((c) => c.id === id) || CUPS[0];
export const cupWins = (id) => record.cups?.[id] || 0;
export const cupOpen = (c) => profile.unlockAll || !c.need || cupWins(c.need) > 0;
const faceUrl = (k) => portraits[k]?.face || '';
// 途中のトーナメント。なければ null
export const liveCupRun = () => (cupRun && !cupRun.done ? cupRun : null);

function paintCupGo() {
  $('cupGo').classList.toggle('wait', cupLoading > 0 || isDrawing);
  $('cupGo').textContent = cupGoLabel();
}

function cupGoLabel() {
  if (isDrawing) return '組み合わせ…';
  if (cupLoading) return 'じゅんび中…';
  if (liveCupRun()) return 'しあい スタート！';
  return cupRun ? 'もう一度！' : 'スタート！';
}

function paintCup() {
  const run = cupRun;
  const live = liveCupRun();
  const cup = cupOf(run ? run.cup : cupSel);
  $('cupBracket').innerHTML = bracketSVG(run, { face: faceUrl, me: run ? run.me : chosenChar(), cup });
  // 変わった所を強調するのは1回だけ
  if (run) run.fresh = [];
  $('cupPick').style.display = live ? 'none' : '';
  $('cupNext').style.display = live ? '' : 'none';
  $('cupQuit').style.display = live ? '' : 'none';
  $('cupCups').innerHTML = CUPS.map(cupButton).join('');
  $('cupMe').innerHTML = meButtons();
  if (live) $('cupNext').innerHTML = nextOpponent(live);
  $('cupMsg').innerHTML = run ? champMessage(run) : '';
  paintCupGo();
}

// カップを選ぶボタン。まだ遊べないカップには、開ける条件を出す
function cupButton(c) {
  const open = cupOpen(c);
  const wins = cupWins(c.id);
  const note = open
    ? `${COURTS[c.court].name}・${WEATHERS[c.weather].name}${wins ? `　${icon(c.icon)}×${wins}` : ''}`
    : `${cupOf(c.need).name.replace('カップ', '')}で ゆうしょう<wbr>したら`;
  return (
    `<button class="cupT${c.id === cupSel ? ' on' : ''}${open ? '' : ' lock'}" data-cup="${c.id}" style="--cc:${c.color}"><i>${icon(open ? c.icon : 'lock')}</i><b>${c.name.replace('カップ', '<wbr>カップ')}</b>` +
    `<small>${note}</small></button>`
  );
}

// 次の相手の顔と、試合の長さ、身につけているギア
function nextOpponent(run) {
  const k = opponentOf(run);
  const round = roundOf(run);
  const gear = cupGear(run);
  preloadGear(gear);
  return `<div class="pickLabel">次の 相手（${round.name}）</div><div class="cn">${faceImg(k)}<div><b>${CHARACTERS[k].name}</b><small>${FORMATS[round.format].short}</small>${gear ? `<small class="gchs">${gearChips(gear, true)}</small>` : ''}</div></div>`;
}

function champMessage(run) {
  if (run.champ === run.me) return `${icon(cupOf(run.cup).icon)} あなたの ゆうしょう！`;
  return run.done ? `${CHARACTERS[run.champ].name}の ゆうしょう` : '';
}

// カップのコートと天気を読む
function loadCupStage() {
  const c = cupOf(liveCupRun() ? cupRun.cup : cupSel);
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
  const ticket = holdTicket();
  // へんしんチケットを使うと、このトーナメントが終わるまで、そのキャラで戦う
  const meKey = ticket ? ticket.k : sel.me;
  const pool = ROSTER.filter((k) => k !== meKey); // なかまでないキャラも出る
  cupRun = newRun(cupSel, meKey, pool);
  cupRun.tk = ticket;
  isDrawing = true;
  paintCupGo();
  $('cupPick').style.display = 'none';
  const fake = { ...cupRun, list: [cupRun.list[0].slice()], fresh: [] };
  const cup = cupOf(cupSel);
  const t0 = performance.now();
  let n = 0;
  const step = () => {
    if (screens.current !== 'cup') {
      isDrawing = false;
      return;
    }
    if (performance.now() - t0 < CONFIG.tournament.shuffle * 1000) {
      for (let i = 1; i < 8; i++) fake.list[0][i] = pool[Math.floor(Math.random() * pool.length)];
      $('cupBracket').innerHTML = bracketSVG(fake, { face: faceUrl, me: meKey, cup });
      if (n++ % 2 === 0) sfx.tap();
      setTimeout(step, 90);
      return;
    }
    isDrawing = false;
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
  const round = ROUNDS[run.round];
  const lv = { ...towerLevel(cup.levels[run.round]), label: round.name, vs: `${cup.name} ${round.name}` };
  startMatch(round.format, {
    cup: run,
    me: run.me,
    meVariant: run.tk?.v,
    cpu: opponentOf(run),
    lv,
    cpuGear: cupGear(run),
    bgm: run.round === ROUNDS.length - 1 ? 'boss' : null,
  });
}

// 試合の結果を反映して、結果画面に出す HTML を返す。ほかの試合の勝敗も決め、優勝したら record.cups に数える
export function cupResult(won) {
  const run = play.cup;
  const cup = cupOf(run.cup);
  playResult(run, won);
  if (run.champ === run.me) {
    record.cups = record.cups || {};
    record.cups[cup.id] = cupWins(cup.id) + 1;
    saveRecord();
    const opened = cupWins(cup.id) === 1 && CUPS.find((c) => c.need === cup.id);
    return `${icon(cup.icon)} ${cup.name} ゆうしょう！<small>${opened ? `${opened.name}が 遊べるように なったよ` : 'おめでとう！'}</small>`;
  }
  if (won) return `<span class="tw">▲ 次は ${roundOf(run).name}！</span>`;
  return `<small>トーナメントは ここまで。${CHARACTERS[run.champ].name}が ゆうしょうしたよ</small>`;
}

// 画面をはなれたら、組み合わせを決める動きを止める
export function stopCupAnim() {
  isDrawing = false;
}

function onCupClick(e) {
  const b = e.target.closest('[data-cup]');
  if (!b || isDrawing) return;
  const c = cupOf(b.dataset.cup);
  if (!cupOpen(c)) {
    toast(`${cupOf(c.need).name}で ゆうしょうすると 遊べるよ！`);
    return;
  }
  cupSel = c.id;
  // 前の結果を消して、新しいカップの表にする
  if (cupRun?.done) cupRun = null;
  loadCupStage();
  paintCup();
}

function onMeClick(e) {
  if (isDrawing) return;
  const changed = pickMe(e);
  if (!changed) return;
  if (changed !== 'ui' && cupRun?.done) cupRun = null;
  paintCup();
}

// トーナメントをやめる。1試合も終わっていなければ、へんしんチケットを返す
function quitCup() {
  if (isDrawing) return;
  returnTicket(cupRun?.tk);
  cupRun = null;
  paintCup();
}

async function onGoClick() {
  if (screens.current !== 'cup' || isDrawing) return;
  if (!liveCupRun()) {
    drawCup();
    return;
  }
  await stage.ready;
  if (screens.current === 'cup' && !isDrawing) startCup();
}

export function initCupScreen() {
  $('cupCups').onclick = onCupClick;
  $('cupMe').onclick = onMeClick;
  $('cupQuit').onclick = quitCup;
  $('cupGo').addEventListener('click', onGoClick);
}
