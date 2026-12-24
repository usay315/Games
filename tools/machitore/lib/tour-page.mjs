// 巡回（tour.mjs）で、1つのページを操作し、画面を撮り、検査する。部分ごとの道順は tour-parts/ にある
import path from 'node:path';
import { TAP_MIN, audit } from '../../pipeline/lib/tour.mjs';
import { KANJI_G1, KANJI_G2 } from '../../pipeline/lib/kanji.mjs';
import { openPage } from './browser.mjs';

const READABLE_KANJI = [...KANJI_G1, ...KANJI_G2, ...'億兆'];
const DEFAULT_TIMEOUT = 20000; // ミリ秒。下も同じ
const START_TIMEOUT = 60000;
// 盤の3Dを作るので、対戦の画面が出るまでは長く待つ
export const GAME_TIMEOUT = 40000;
const EVENT_TIMEOUT = 70000;
const TITLE = '.title';

// 出来事を撮る間の速さ。遅くしないと、撮る前に演出が終わる
const EVENT_SPEED = 0.12;
const FAST_SPEED = 60;

// ---------- ページの中で動く関数。外の変数は使えない ----------
function fillStorage(storage) {
  for (const [key, value] of Object.entries(storage)) localStorage.setItem(`machitore.${key}`, JSON.stringify(value));
}

// ふりがなのない漢字のうち、readableKanji にないものを { 漢字: その文 } で返す
// 大人向けの文（.adult と .cap）は調べない
function findBareKanji(readableKanji) {
  const readable = new Set(readableKanji);
  const found = {};
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const { parentElement: parent, textContent: text } = walker.currentNode;
    const isSkipped = !parent || parent.closest('script,style,noscript,ruby,.adult,.cap');
    if (isSkipped || !parent.getClientRects().length) continue;
    for (const character of text) {
      if (/[\u4e00-\u9fff]/.test(character) && !readable.has(character)) found[character] = text.trim().slice(0, 24);
    }
  }
  return found;
}

// audit は .overlay を最も手前の窓とみなす。まちトレ！の窓は .sheet なので、検査の間だけ目印を付ける
function markTopSheet() {
  [...document.querySelectorAll('#panel .sheet')].at(-1)?.classList.add('overlay');
}

function unmarkSheets() {
  for (const element of document.querySelectorAll('.overlay')) element.classList.remove('overlay');
}

function renderInfo() {
  const render = window.__mt.play?.stage.renderer.info.render;
  return render ? { calls: render.calls, triangles: render.triangles } : null;
}

// 出来事を1つ、ゆっくり見せ始める。ゲームが速さを変えても、撮り終わるまで遅いままにする
function startEvent({ event, slowSpeed }) {
  const { play } = window.__mt;
  const { stage } = play;
  play.hud.setAct('');
  stage.speed = slowSpeed;
  const originalSpeed = Object.getOwnPropertyDescriptor(stage, 'speed');
  Object.defineProperty(stage, 'speed', { get: () => slowSpeed, set() {}, configurable: true });
  window.__tourEvent = {
    isDone: false,
    speedUp(speed) {
      Object.defineProperty(stage, 'speed', originalSpeed);
      stage.speed = speed;
    },
  };
  play.present([event]).then(() => {
    window.__tourEvent.isDone = true;
  });
}

// A4の紙からはみ出したページの番号（1から）を返す
function overflowingPapers() {
  return [...document.querySelectorAll('.shi .paper')].flatMap((paper, i) => {
    const overflows = paper.scrollHeight - paper.clientHeight > 1 || paper.scrollWidth - paper.clientWidth > 1;
    return overflows ? [i + 1] : [];
  });
}

const click = (selector) => {
  const element = document.querySelector(selector);
  if (!element) throw new Error(`ボタンがない：${selector}`);
  element.click();
};

// lib/ のファイルの関数を、ページの中で読みこんで動かす
const callModule = async ({ file, name, args }) => {
  const module = await import(`/tools/machitore/lib/${file}`);
  return module[name](...args);
};

// ---------- 操作と検査 ----------
// storage は、開く前に端末に入れておく記録（tour-fixtures.mjs）
export async function openTourPage({ browser, url }, { viewport, mapId, outDir, storage }) {
  const page = await openPage(browser, {
    viewport: { width: viewport.width, height: viewport.height },
    deviceScaleFactor: 1,
    hasTouch: viewport.touch,
    isMobile: Boolean(viewport.mobile),
    reducedMotion: 'reduce',
  });
  page.setDefaultTimeout(DEFAULT_TIMEOUT);
  const screens = []; // 撮った画面ごとの検査の結果
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error.message)));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.addInitScript(fillStorage, storage);
  await page.goto(`${url}/machitore/index.html?q=low&speed=60`);
  await page.waitForFunction('window.__mt?.ready', null, { timeout: START_TIMEOUT });

  const imagePath = (name) => path.join(outDir, `${viewport.id}-${name}.png`);
  const tour = {
    page,
    viewport,
    mapId,
    screens,
    addError: (message) => errors.push(message),

    // ---------- 進む、押す、待つ ----------
    // ゲームの画面の切りかえ（navigator.js の go）を直接呼ぶ
    go: (screen, argument) => page.evaluate(([name, value]) => void window.__mt.go(name, value), [screen, argument]),
    tap: (selector) => page.evaluate(click, selector),
    wait: (milliseconds) => page.waitForTimeout(milliseconds),
    waitFor: (selector, timeout = DEFAULT_TIMEOUT) => page.waitForSelector(selector, { timeout }),
    exists: async (selector) => Boolean(await page.$(selector)),
    closeSheet: () => tour.tap('#panel .sheet [data-x]'),
    clearPanel: () => page.evaluate(() => document.querySelector('#panel').replaceChildren()),
    scrollToEnd: (selector) =>
      page.evaluate((target) => {
        const element = document.querySelector(target);
        element.scrollTop = element.scrollHeight;
      }, selector),
    async returnToTitle() {
      await tour.go('title');
      await tour.waitFor(TITLE);
    },
    // 保存の枠（0〜2）からつづきを始めて、selector の画面が出るまで待つ
    async resumeSave(slot, selector) {
      await tour.go('resume', slot);
      await tour.waitFor(selector, GAME_TIMEOUT);
    },
    makeSaves: (name, ...args) => page.evaluate(callModule, { file: 'tour-saves.mjs', name, args }),
    pressFirst: (selectors) =>
      page.evaluate(callModule, { file: 'page-robot.mjs', name: 'pressFirst', args: [selectors] }),
    visibleScreen: (screenSelectors) =>
      page.evaluate(callModule, { file: 'page-robot.mjs', name: 'visibleScreen', args: [screenSelectors] }),

    // ---------- 撮る、調べる ----------
    async shot(name) {
      await tour.wait(260); // 画面が出るときの動きが終わるまで
      await page.screenshot({ path: imagePath(name) });
      await page.evaluate(markTopSheet);
      const layout = await page.evaluate(audit, { okStr: [], tap: TAP_MIN });
      const kanji = await page.evaluate(findBareKanji, READABLE_KANJI);
      await page.evaluate(unmarkSheets);
      screens.push({ name, layout, kanji, render: await page.evaluate(renderInfo) });
    },
    overflowingPapers: () => page.evaluate(overflowingPapers),

    // 出来事を1つ見せて、selector が出たところで撮り、見せ終わるまで画面をさわる
    async shotEvent(event, selector, name) {
      await page.evaluate(startEvent, { event, slowSpeed: EVENT_SPEED });
      await tour.waitFor(selector, EVENT_TIMEOUT);
      await tour.wait(250);
      await tour.shot(name);
      await page.evaluate((speed) => window.__tourEvent.speedUp(speed), FAST_SPEED);
      for (let i = 0; i < 60 && !(await page.evaluate('window.__tourEvent.isDone')); i++) {
        await page.evaluate(() => document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
        await tour.wait(80);
      }
    },

    // 途中で止まったときの画面を残す
    shotFailure: (partKey) => page.screenshot({ path: imagePath(`${partKey}-99-error`) }),

    // ゲームの中で起きたエラーも集めて、ページを閉じる
    async finish() {
      const gameErrors = await page.evaluate('window.__mt?.errors || []').catch(() => []);
      await page.context().close();
      return { screens, errors: [...new Set([...errors, ...gameErrors])] };
    },
  };
  return tour;
}
