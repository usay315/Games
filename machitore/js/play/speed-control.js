// 進む速さ。全員の手番にかかる速さ、CPU の手番の速さ、「この番をとばす」を合わせて stage.speed を決める
import { settings, setSetting } from '../save/settings.js';
import { $, toast } from '../ui/dom.js';
import { SPEED_OPTIONS, CPU_SPEED_RATE } from '../ui/settings-rows.js';

// 自動テスト用。?speed=60 のように付けると、設定に関係なくこの速さで進む
const TEST_SPEED = Number(new URLSearchParams(location.search).get('speed')) || 0;

// この速さから、読み上げと飾りの演出を省く
const FAST_SPEED = 3;
// この速さから、CPU の手番の説明とお知らせも省く。「とばす」のときだけ届く
const SKIP_SPEED = 6;

// 演出を「みじかく」にしているか
export const isBrief = () => settings().scene === 'short';

export const isTestRun = TEST_SPEED > 0;

export function createSpeedControl({ stage, hud, waits }) {
  const speedButton = $('[data-t="fast"]', hud.tools);
  let isWatching = false; // CPU の手番を見ている間は true
  let isSkippingTurn = false;

  function showPaceName() {
    const option = SPEED_OPTIONS.find(([rate]) => rate === settings().pace);
    speedButton.lastElementChild.textContent = option?.[1] || '';
  }

  function speedFor(isHuman) {
    const { pace, cpu } = settings();
    if (TEST_SPEED) return TEST_SPEED;
    if (isHuman) return pace;
    if (isSkippingTurn || cpu === 'skip') return CPU_SPEED_RATE.skip;
    return pace * (CPU_SPEED_RATE[cpu] || 1);
  }

  function apply(isHuman) {
    stage.speed = speedFor(isHuman);
  }

  function refresh() {
    showPaceName();
    apply(!isWatching);
  }

  function cyclePace() {
    const index = SPEED_OPTIONS.findIndex(([rate]) => rate === settings().pace);
    const [rate, label] = SPEED_OPTIONS[(index + 1) % SPEED_OPTIONS.length];
    setSetting('pace', rate);
    refresh();
    toast(`すすむ はやさ：<b>${label}</b>`, 1000);
  }

  function updateSkipButton() {
    if (!isWatching || TEST_SPEED || settings().cpu === 'skip') {
      hud.setAct('');
      return;
    }
    const bar = hud.setAct('<button class="btn skipT" data-a="jump">⏭ この 番を とばす</button>', 'cpu');
    bar.onclick = (event) => {
      if (!event.target.closest('[data-a="jump"]')) return;
      isSkippingTurn = true;
      apply(false);
      hud.setAct('');
      waits.skip();
    };
  }

  // 手番の途中で、行動する人が人か CPU かに変わったときの切りかえ
  function switchTo(isHuman) {
    isWatching = !isHuman;
    apply(isHuman);
    updateSkipButton();
  }

  // 手番の始まり。「この番をとばす」は、次の人の手番が来るまで続く
  function startTurn(isHuman) {
    if (isHuman) isSkippingTurn = false;
    switchTo(isHuman);
  }

  showPaceName();
  return {
    apply,
    refresh,
    cyclePace,
    switchTo,
    startTurn,
    isWatching: () => isWatching,
    isFast: () => stage.speed >= FAST_SPEED,
    isSkipping: () => stage.speed >= SKIP_SPEED,
    // 表示時間（ミリ秒）を、速さに合わせて縮める。rate は速さの効き方で、小さいほど縮みにくい。元より長くはしない
    shorten: (ms, rate) => ms / Math.max(1, stage.speed * rate),
  };
}
