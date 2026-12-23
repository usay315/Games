// チャンピオン・タワー（10階）。地図と、次に挑戦する階の表示・試合後の進み方
// 3階と8階に中ボス、5階と10階にボスがいる。10階で勝つと優勝。階の内容は js/stages.js の TOWER
import { CONFIG } from '../config.js';
import { CHARACTERS } from '../characters.js';
import { sfx } from '../sound.js';
import { FORMATS } from '../match.js';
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

const TOWER_KEY = 'tennis.tower';
// 進み具合。floor は次に挑戦する階、top は勝った一番上の階、clears は優勝した回数
export const tower = loadTower();
function loadTower() {
  const t = { floor: 1, clears: 0, ...readJSON(TOWER_KEY, {}) };
  t.floor = clamp(Math.floor(t.floor) || 1, 1, TOWER.length);
  // top のない保存データでは、floor と clears から求める
  t.top = Math.max(t.top || 0, t.floor - 1, t.clears ? TOWER.length : 0);
  delete t.lose; // もう使わない値を消す
  return t;
}
export const saveTower = () => writeJSON(TOWER_KEY, tower);
export const towerFloor = () => TOWER[tower.floor - 1];
export const bossWord = (f) => (f.mid ? '中ボス' : 'ボス');
const towerCpuLevel = (f) => ({
  ...towerLevel(f.level),
  label: `${f.floor}階`,
  vs: f.boss ? bossWord(f) : `タワー ${f.floor}階`,
});
// 今回の挑戦でまだ勝っていないボスは、地図で隠す。優勝して1階にもどると、また隠れる
export const isHiddenFloor = (f) => f.boss && f.floor >= tower.floor;
// 読みこみ中のコートの数。0 になるまで、挑戦のボタンを待ちの表示にする
let towerLoading = 0;
// その階の相手の名前。隠してあるボスは「？？？」にする
function cpuName(f, key) {
  if (isHiddenFloor(f)) return '？？？';
  return `${f.variant ? CONFIG.variants[f.variant].name : ''}${CHARACTERS[key].name}`;
}

// 名前の下に書く、ボスの階の種類
function bossNote(f) {
  if (f.final) return `フィーバーカップ 決勝 ${icon('cup')}`;
  if (f.hp) return `${bossWord(f)}・HP バトル`;
  return f.boss ? bossWord(f) : '';
}

// 地図は上が10階。climb なら、いまの階へのぼってきた動きを見せる
function paintTower({ climb = false } = {}) {
  $('towerCups').innerHTML = tower.clears ? `${icon('cup')}×${tower.clears}` : '';
  $('towerList').innerHTML = TOWER.slice()
    .reverse()
    .map((f) => floorRow(f, climb))
    .join('');
  const next = towerFloor();
  preloadGear(next.gear);
  $('towerNext').innerHTML = nextFloorCard(next);
  // 自分のキャラと、へんしんチケット
  $('towerMe').innerHTML = meButtons();
  $('towerGo').classList.toggle('wait', towerLoading > 0);
  $('towerGo').textContent = towerLoading > 0 ? 'じゅんび中…' : `${next.floor}階に ちょうせん！`;
}

// 地図の1階分
function floorRow(f, climb) {
  const cur = tower.floor;
  const done = f.floor < cur;
  const now = f.floor === cur;
  const key = towerCpu(f, chosenChar());
  const hide = isHiddenFloor(f);
  const cls = [
    'fl',
    f.boss ? `boss ${f.variant}` : '',
    done ? 'done' : '',
    now ? 'now' : '',
    climb && f.floor === cur - 1 ? 'justDone' : '',
    climb && now ? 'arrive' : '',
  ]
    .filter(Boolean)
    .join(' ');
  let look = f.variant ? `v-${f.variant}` : '';
  if (hide) look = 'hide';
  let mark = now ? '今' : '';
  if (done) mark = icon('check');
  const note = bossNote(f);
  return (
    `<div class="${cls}"><b class="no">${f.floor}<small>階</small></b>` +
    `<img src="${portraits[key]?.face || ''}" alt="" class="${look}">` +
    `<span class="nm">${cpuName(f, key)}${note ? `<small>${note}</small>` : ''}</span>` +
    `<span class="gr">${hide ? '' : gearChips(f.gear)}</span>` +
    `<i class="sw" style="--sw:${cssColor(COURTS[f.court].swatch)}"></i><i class="wi">${icon(WEATHERS[f.weather].icon)}</i>` +
    `<span class="st">${mark}</span></div>`
  );
}

// 次に挑戦する階の説明。隠してあるボスの階では、ギアの代わりにひとことを出す
function nextFloorCard(f) {
  const key = towerCpu(f, chosenChar());
  const hide = isHiddenFloor(f);
  let note = f.gear ? `<small class="gchs">${gearChips(f.gear, true)}</small>` : '';
  if (hide) note = `<small class="bossNote">${bossWord(f)}の 階！ だれが 来るかな？</small>`;
  return (
    `<img src="${portraits[key]?.face || ''}" alt="" class="${hide ? 'hide' : ''}">` +
    `<div><b>${f.floor}階：${cpuName(f, key)}</b>` +
    `<small>${COURTS[f.court].name}・${WEATHERS[f.weather].name}・${f.hp ? 'ボス HP バトル' : FORMATS[f.format]?.short || ''}</small>` +
    `${note}</div>`
  );
}

export function enterTower(params = {}) {
  if (G.match || G.phase !== 'title') clearCourt();
  paintShowcase();
  // その階のコートと天気を読みこむ。フリー対戦で選んだコートと天気は変えない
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
  // へんしんチケットを選んでいれば、この試合だけに使う
  play.towerTicket = holdTicket();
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

// 試合の結果を反映し、結果の画面に出す HTML を返す
// 勝つと1階のぼる。10階で勝つと優勝で、1階にもどる。負けても階は変わらない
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
