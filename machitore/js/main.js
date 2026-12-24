// ゲームの入り口。画面の行き来と道具のための窓口を用意し、文字と地球を読みこんでからタイトルを出す
//
// 読みこんだだけで動き始めるのは、このファイルだけにする。
import { exposeDebugApi, markDebugReady } from './debug-api.js';
import { createNavigator } from './navigator.js';
import { initSound, playBgm } from './sound/sound.js';
import { createTitleGlobe } from './title-globe.js';
import { initButtonSounds } from './ui/button-sounds.js';
import { $ } from './ui/dom.js';
import { showErrorScreen } from './ui/error-screen.js';
import { showTitle } from './ui/screens/title.js';

const FONTS = ["400 40px 'MT Head'", "400 40px 'MT Display'", "700 20px 'MT Body'"];
// 文字の読みこみをあきらめて始めるまでの時間（ミリ秒）
const FONT_TIMEOUT_MS = 3500;

// 地図の文字は canvas に描くので、始める前に読んでおく
function waitForFonts() {
  const loads = FONTS.map((font) => document.fonts.load(font, 'まち日本').catch(() => {}));
  const timeout = new Promise((resolve) => setTimeout(resolve, FONT_TIMEOUT_MS));
  return Promise.race([Promise.all(loads), timeout]);
}

// 音は、最初に画面をさわるまで鳴らせない。長押しのメニューと拡大は、遊びのじゃまになるので止める
function listenToInput() {
  for (const type of ['pointerdown', 'keydown', 'touchend']) addEventListener(type, initSound, { passive: true });
  for (const type of ['gesturestart', 'dblclick', 'contextmenu']) {
    document.addEventListener(type, (event) => event.preventDefault());
  }
}

function hideBootScreen() {
  const boot = $('#boot');
  boot.style.opacity = 0;
  setTimeout(() => boot.remove(), 350);
}

async function start() {
  const titleGlobe = createTitleGlobe($('#view'));
  const { go } = createNavigator({ canvas: $('#view'), titleGlobe });
  exposeDebugApi({ go, titleGlobe });
  initButtonSounds();
  listenToInput();
  await waitForFonts();
  await titleGlobe.start();
  showTitle(go);
  playBgm('menu');
  hideBootScreen();
  markDebugReady();
}

start().catch(showErrorScreen);
