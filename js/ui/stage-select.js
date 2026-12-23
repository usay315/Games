// コートと天気の選択。カードを押すと、後ろに見える3Dがすぐ変わる
// 夕方や夜の空はここで読みこみ、終わってから試合を始める。試合の途中で止まるのを防ぐため
import { readJSON, writeJSON } from '../storage.js';
import { COURTS, WEATHERS, pickWeathers } from '../stages.js';
import { icon } from '../icons.js';
import { cssColor } from '../util.js';
import { $ } from '../dom.js';
import { paintFesta } from '../game/happening.js';
import { stage } from '../game/scene-setup.js';
import { startMatch } from '../game/start-match.js';
import { G, play } from '../game/state.js';
import { stopRoulette, roulette } from './roulette.js';
import { screens, clearCourt } from './screen-flow.js';

const STAGE_KEY = 'tennis.stage';
const stageSel = loadStageSel();
function loadStageSel() {
  const { court, weather } = readJSON(STAGE_KEY, {});
  return {
    court: COURTS[court] ? court : 'hard',
    // only はそのコート専用の天気（宇宙など）。ほかのコートでは使えないので、選んだ天気として残さない
    weather: WEATHERS[weather] && !WEATHERS[weather].only ? weather : 'sunny',
  };
}
// 読みこみ中のコートと天気の数。0 になるまで、スタートのボタンを待ちの表示にする
let stageLoading = 0;
function paintStage() {
  for (const b of $('pickCourt').children) b.classList.toggle('on', b.dataset.court === stageSel.court);
  for (const b of $('pickWeather').children) b.classList.toggle('on', b.dataset.weather === stageSel.weather);
  // 宇宙のコートでは天気を選べない。選んであった天気は残し、ほかのコートにもどすと元にもどる
  const noWeather = !!COURTS[stageSel.court]?.weather;
  $('pickWeather').classList.toggle('lock', noWeather);
  $('rollWeather').disabled = noWeather;
  $('wxNote').hidden = !noWeather;
  $('stageGo').classList.toggle('wait', stageLoading > 0);
  $('stageGo').textContent = stageLoading > 0 ? 'じゅんび中…' : 'しあい スタート！';
  paintFesta();
}

function applyStage() {
  writeJSON(STAGE_KEY, stageSel);
  stageLoading++;
  paintStage();
  return stage.set(stageSel).finally(() => {
    stageLoading--;
    paintStage();
  });
}

export function enterStage() {
  if (G.match || G.phase !== 'title') clearCourt();
  $('pickCourt').innerHTML = Object.entries(COURTS)
    .map(
      ([k, c]) =>
        `<button class="tile" data-court="${k}"><i class="sw" style="--sw:${cssColor(c.swatch)}"></i><b>${c.name}</b><small>${c.sub}</small></button>`,
    )
    .join('');
  $('pickWeather').innerHTML = pickWeathers()
    .map((k) => {
      const w = WEATHERS[k];
      return `<button class="tile${w.happen ? ' hap' : ''}" data-weather="${k}"><i class="ic">${icon(w.icon)}</i><b>${w.name}</b>${w.sub ? `<small>${w.sub}</small>` : ''}</button>`;
    })
    .join('');
  applyStage();
}

export function initStageSelect() {
  $('pickCourt').onclick = (e) => {
    // ルーレットが押した click は isTrusted が false になる。手で押したときだけ、ルーレットを止める
    if (e.isTrusted) stopRoulette($('rollCourt'));
    const b = e.target.closest('[data-court]');
    if (b) {
      stageSel.court = b.dataset.court;
      applyStage();
    }
  };
  $('pickWeather').onclick = (e) => {
    if (e.isTrusted) stopRoulette($('rollWeather'));
    const b = e.target.closest('[data-weather]');
    if (b) {
      stageSel.weather = b.dataset.weather;
      applyStage();
    }
  };
  $('rollCourt').onclick = () => roulette($('rollCourt'), 'stage', [...$('pickCourt').children]);
  $('rollWeather').onclick = () =>
    !$('rollWeather').disabled && roulette($('rollWeather'), 'stage', [...$('pickWeather').children]);
  $('stageGo').addEventListener('click', async () => {
    if (screens.current !== 'stage') return;
    await stage.ready;
    if (screens.current === 'stage') startMatch(play.nextFormat);
  });
}
