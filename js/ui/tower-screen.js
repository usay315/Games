// チャンピオン・タワー（10階。5階は中ボス、10階はボス）
import { CONFIG } from '../config.js';
import { CHARACTERS } from '../characters.js';
import { sfx } from '../sound.js';
import { COURTS, WEATHERS, TOWER, towerCpu, towerLevel } from '../stages.js';
import { icon } from '../icons.js';
import { clamp, cssColor } from '../util.js';
import { readJSON, writeJSON } from '../storage.js';
import { $ } from '../dom.js';
import { portraits } from '../game/roster.js';
import { stage } from '../game/scene-setup.js';
import { sel } from '../game/selection.js';
import { startMatch } from '../game/start-match.js';
import { G, play } from '../game/state.js';
import { gearChips, preloadGear } from './gear-popup.js';
import { toast } from './hud.js';
import { chosenChar, meButtons, pickMe, holdTicket } from './me-picker.js';
import { paintShowcase } from './menu-tour.js';
import { screens, clearCourt } from './screen-flow.js';

// 地図：下が1かい、上が10かい（フィーバーカップ けっしょう）。いまの階・のぼった階・まだの階。まだ行っていないボスは「？？？」
// 保存（この端末）：いまの階・ゆうしょうの数（まけても つよさは かわらない。前の 版の「階ごとの 負けの 数」は 読んだら すてる）
const TOWER_KEY = 'tennis.tower';
export const tower = loadTower();
function loadTower() {
  const t = { floor: 1, clears: 0, ...readJSON(TOWER_KEY, {}) };
  t.floor = clamp(Math.floor(t.floor) || 1, 1, TOWER.length);
  t.top = Math.max(t.top || 0, t.floor - 1, t.clears ? TOWER.length : 0); // 勝ったいちばん上の階
  delete t.lose; // 以前の版が保存していた値。いまは使わない
  return t;
}
export const saveTower = () => writeJSON(TOWER_KEY, tower);
export const towerFloor = () => TOWER[tower.floor - 1];
export const bossWord = (f) => (f.mid ? '中ボス' : 'ボス'); // ちゅうボス：きょだい・ぼうそう（1ゲーム）
const towerCpuLevel = (f) => ({
  ...towerLevel(f.level),
  label: `${f.floor}階`,
  vs: f.boss ? bossWord(f) : `タワー ${f.floor}階`,
});
const FORMAT_NAME = { game1: '1ゲーム', game3: '3ゲーム先取', set1: '1セット' };
export const isHiddenFloor = (f) => f.boss && f.floor >= tower.floor; // まだ勝っていないボスは ひみつ（らんにゅうで わかる）
let towerLoading = 0;
function paintTower({ climb = false } = {}) {
  const cur = tower.floor;
  $('towerCups').innerHTML = tower.clears ? `${icon('cup')}×${tower.clears}` : '';
  $('towerList').innerHTML = TOWER.slice()
    .reverse()
    .map((f) => {
      const key = towerCpu(f, chosenChar());
      const c = CHARACTERS[key];
      const V = CONFIG.variants[f.variant];
      const hide = isHiddenFloor(f);
      const cls = [
        'fl',
        f.boss ? `boss ${f.variant}` : '',
        f.floor < cur ? 'done' : '',
        f.floor === cur ? 'now' : '',
        climb && f.floor === cur - 1 ? 'justDone' : '',
        climb && f.floor === cur ? 'arrive' : '',
      ]
        .filter(Boolean)
        .join(' ');
      const img = `<img src="${portraits[key]?.face || ''}" alt="" class="${hide ? 'hide' : f.variant ? `v-${f.variant}` : ''}">`;
      const sub = f.final
        ? `フィーバーカップ 決勝 ${icon('cup')}`
        : f.hp
          ? `${bossWord(f)}・HP バトル`
          : f.boss
            ? bossWord(f)
            : '';
      return (
        `<div class="${cls}"><b class="no">${f.floor}<small>階</small></b>${img}<span class="nm">${hide ? '？？？' : V ? `${V.name}${c.name}` : c.name}${sub ? `<small>${sub}</small>` : ''}</span>` +
        `<span class="gr">${hide ? '' : gearChips(f.gear)}</span>` + // CPU の ギア（G-2b）
        `<i class="sw" style="--sw:${cssColor(COURTS[f.court].swatch)}"></i><i class="wi">${icon(WEATHERS[f.weather].icon)}</i>` +
        `<span class="st">${f.floor < cur ? icon('check') : f.floor === cur ? '今' : ''}</span></div>`
      );
    })
    .join('');
  // つぎの あいて
  const f = towerFloor();
  const key = towerCpu(f, chosenChar());
  const hide = isHiddenFloor(f);
  const V = CONFIG.variants[f.variant];
  preloadGear(f.gear);
  $('towerNext').innerHTML =
    `<img src="${portraits[key]?.face || ''}" alt="" class="${hide ? 'hide' : ''}">` +
    `<div><b>${f.floor}階：${hide ? '？？？' : V ? `${V.name}${CHARACTERS[key].name}` : CHARACTERS[key].name}</b>` +
    `<small>${COURTS[f.court].name}・${WEATHERS[f.weather].name}・${f.hp ? 'ボス HP バトル' : FORMAT_NAME[f.format] || ''}</small>` +
    `${hide ? `<small class="bossNote">${bossWord(f)}の 階！ だれが 来るかな？</small>` : f.gear ? `<small class="gchs">${gearChips(f.gear, true)}</small>` : ''}</div>`;
  // じぶんの キャラ（つかえる キャラだけ）＋ へんしんチケット
  $('towerMe').innerHTML = meButtons();
  $('towerGo').classList.toggle('wait', towerLoading > 0);
  $('towerGo').textContent = towerLoading > 0 ? 'じゅんび中…' : `${f.floor}階に ちょうせん！`;
}

export function enterTower(params = {}) {
  if (G.match || G.phase !== 'title') clearCourt();
  paintShowcase();
  // コート・てんきは、その階のもの（ゆうがた・よるの空は ここで読む。フリーたいせんの えらんだものは かえない）
  const f = towerFloor();
  towerLoading++;
  stage.set({ court: f.court, weather: f.weather }).finally(() => {
    towerLoading--;
    if (screens.current === 'tower') paintTower();
  });
  paintTower(params);
  if (params.climb) {
    setTimeout(() => {
      if (screens.current === 'tower') sfx.towerUp();
    }, 250);
  }
  if (params.champion) {
    sfx.charge();
    toast('フィーバーカップ ゆうしょう！ おめでとう！', 'cup');
  }
  $('towerList').querySelector('.now')?.scrollIntoView({ block: 'center' });
}

export function startTower() {
  const f = towerFloor();
  play.towerTicket = holdTicket(); // へんしんチケット（えらんで いれば）。この しあい だけ
  const meKey = play.towerTicket ? play.towerTicket.k : sel.me;
  startMatch(f.format, {
    floor: f,
    me: meKey,
    meVariant: play.towerTicket?.v,
    cpu: towerCpu(f, meKey),
    variant: f.variant,
    lv: towerCpuLevel(f),
  });
}

// 試合のあと（showOver）：勝ったら1つのぼる（10かいで勝ったら ゆうしょう → 1かいから）。負けたら その階に もう一度
export function towerResult(won) {
  const f = play.tower;
  if (won) {
    tower.top = Math.max(tower.top || 0, f.floor);
    if (f.final) {
      tower.clears = (tower.clears || 0) + 1;
      tower.floor = 1;
    } else tower.floor = f.floor + 1;
  }
  saveTower();
  if (won) {
    return f.final
      ? `${icon('cup')} フィーバーカップ ゆうしょう！<small>タワーの てっぺん だよ。おめでとう！</small>`
      : `<span class="tw">▲ 次は ${f.floor + 1}階！</span>`;
  }
  return `<small>${f.floor}階から もう一度 できるよ</small>`;
}

export function initTowerScreen() {
  $('towerMe').onclick = (e) => {
    if (pickMe(e)) paintTower();
  };
  $('towerGo').addEventListener('click', async () => {
    if (screens.current !== 'tower') return;
    await stage.ready;
    if (screens.current === 'tower') startTower();
  });
}
