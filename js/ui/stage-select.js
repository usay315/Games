// コートと天気の選択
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

// コート＆てんき：3つずつのカード。おすと、うしろの 3D（コートの色・空・光）が すぐ かわる。ゆうがた・よるの空は ここで読む
//   「しあい スタート」は、読みおわってから（試合の前に読みおえる。試合のとちゅうで止まらない）
const STAGE_KEY = 'tennis.stage';
const stageSel = loadStageSel();
function loadStageSel() {
  const { court, weather } = readJSON(STAGE_KEY, {});
  return {
    court: COURTS[court] ? court : 'hard',
    weather: WEATHERS[weather] && !WEATHERS[weather].only ? weather : 'sunny', // only：そのコート専用の天気は、えらんだ天気として残さない
  };
}
let stageLoading = 0;
function paintStage() {
  for (const b of $('pickCourt').children) b.classList.toggle('on', b.dataset.court === stageSel.court);
  for (const b of $('pickWeather').children) b.classList.toggle('on', b.dataset.weather === stageSel.weather);
  // うちゅう：天気は えらべない（カードを うすく・おまかせも 止める）。ほかの コートに もどすと 前の 天気に もどる
  const noWx = !!COURTS[stageSel.court]?.weather;
  $('pickWeather').classList.toggle('lock', noWx);
  $('rollWeather').disabled = noWx;
  $('wxNote').hidden = !noWx;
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
    .map((k) => [k, WEATHERS[k]])
    .map(
      ([k, w]) =>
        `<button class="tile${w.happen ? ' hap' : ''}" data-weather="${k}"><i class="ic">${icon(w.icon)}</i><b>${w.name}</b>${w.sub ? `<small>${w.sub}</small>` : ''}</button>`,
    )
    .join(''); // 2だんめは ハプニング天気（ひとこと つき）
  applyStage();
}

export function initStageSelect() {
  $('pickCourt').onclick = (e) => {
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
