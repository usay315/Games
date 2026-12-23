// 動作確認と道具のための窓口（window.__game）
//
// tools/pipeline の balance と shots --preset tour、ブラウザの開発者ツールから使う。ゲーム本体からは使わない。
// 項目の名前を変えるときは、tools/pipeline/lib も合わせて直す。
import { CONFIG } from './config.js';
import { tossApex } from './ball.js';
import { CHARACTERS } from './characters.js';
import { matchCoins } from './coins.js';
import { cpuGear } from './gears.js';
import { HAPPENINGS, happenList } from './happenings.js';
import { currentServer } from './match.js';
import { myClean } from './mychar.js';
import { loadNews } from './newspaper.js';
import { sfx } from './sound.js';
import { TOWER, towerCpu, towerLevel, CUPS, ROUNDS } from './stages.js';
import { playResult } from './tournament.js';
import { SIM } from './url-params.js';
import { me, cpu, setChar } from './game/actors.js';
import { feed } from './game/ball-feeder.js';
import { orbit } from './game/camera.js';
import { demo } from './game/demo-match.js';
import { HIT_FEEL_ON, SP_SHOW_ON, hitFeel, spUpStart } from './game/feel.js';
import { festa, setFesta, setHap, showHapBand, startNextHap } from './game/happening.js';
import { updateJust } from './game/just-timing.js';
import { STEP, tick } from './game/loop.js';
import { applyMy } from './game/my-player.js';
import { onShot, computeChance } from './game/player-shot.js';
import { endPoint } from './game/points.js';
import { startPractice } from './game/practice-match.js';
import { record } from './game/profile.js';
import { ROSTER, portraits } from './game/roster.js';
import * as parts from './game/scene-setup.js';
import { shootTo, finishShot, onBallStruck, specialOf } from './game/shot.js';
import { startMatch } from './game/start-match.js';
import { G, ball } from './game/state.js';
import { cap, capPull, capOpen, capAsk, capAskEnd } from './ui/capsule-screen.js';
import { cupRun, setCupRun, startCup } from './ui/cup-screen.js';
import { menuTab } from './ui/menu-screen.js';
import { tour, tourPaint, tourGo } from './ui/menu-tour.js';
import { navi, tutorial } from './ui/navigator.js';
import { newsNow, openNews, reporter } from './ui/news-view.js';
import { preview, bubble } from './ui/preview.js';
import { showOver } from './ui/result-screen.js';
import { grantGears, growStadium, trophiesNow } from './ui/rewards.js';
import { screens } from './ui/screen-flow.js';
import { survRun, setSurvRun, startSurv, survSpin, survCpuLevel, survPickNext } from './ui/survival-screen.js';
import { tower, startTower, saveTower } from './ui/tower-screen.js';
import { newVersion } from './ui/update-check.js';
import { vsShoot } from './ui/vs-screen.js';

export function exposeDebugApi() {
  const { machine, standFlags, targets } = parts;
  window.__game = {
    // 状態とキャラ
    G,
    me,
    cpu,
    ball,
    setChar,
    specOf: specialOf,
    // 3D の部品
    ballView: parts.ballView,
    scene: parts.scene,
    camera: parts.camera,
    renderer: parts.renderer,
    post: parts.post,
    light: parts.light,
    world: parts.world,
    stadium: parts.stadium,
    stage: parts.stage,
    weather: parts.weather,
    space: parts.space,
    showcase: parts.showcase,
    entrance: parts.entrance,
    bossMarks: parts.bossMarks,
    fx: parts.fx,
    spx: parts.specials,
    traj: parts.trajectory,
    fever: parts.fever,
    events: parts.bus,
    sfx,
    orbit,
    // 試合の操作
    shootTo,
    finishShot,
    onBallStruck,
    updateJust,
    hitFeel: HIT_FEEL_ON ? hitFeel : null,
    spShow: SP_SHOW_ON ? { up: spUpStart } : null,
    hap: {
      set: setHap,
      band: showHapBand,
      next: startNextHap,
      point: (winner, text = 'ナイス！') => endPoint(winner, text),
      get festa() {
        return festa;
      },
      set festa(on) {
        setFesta(on);
      },
    },
    demo,
    feed,
    // 画面
    screens,
    menuTab,
    tour,
    tourPaint,
    tourGo,
    preview,
    bubble,
    portraits,
    navi,
    tutorial,
    showOver,
    vsShoot: (who = 'me') => vsShoot(who === 'cpu' ? cpu : me),
    gearNews: grantGears,
    newVer: newVersion,
    // モードごとの進み具合と操作
    tower: { state: tower, TOWER, start: startTower, save: saveTower },
    cup: {
      get run() {
        return cupRun;
      },
      set run(v) {
        setCupRun(v);
      },
      start: startCup,
      CUPS,
      playResult,
    },
    surv: {
      get run() {
        return survRun;
      },
      set run(v) {
        setSurvRun(v);
      },
      start: startSurv,
      spin: survSpin,
      level: survCpuLevel,
      pickNext: survPickNext,
    },
    practice: { targets, start: startPractice, record, trophies: () => trophiesNow() },
    capsule: { cap, machine, pull: capPull, open: capOpen, ask: capAsk, answer: capAskEnd, record },
    stand: { flags: standFlags, grow: growStadium },
    news: {
      reporter,
      open: openNews,
      list: loadNews,
      get now() {
        return newsNow;
      },
    },
    // 描画を待たずに、ゲームの時計だけを sec 秒進める。each(i) が false を返したら止まる
    advance(sec, each) {
      for (let i = 0, n = Math.round(sec / STEP); i < n; i++) {
        tick(STEP);
        if (each && each(i) === false) break;
      }
    },
  };
  // 試合を早送りするバランスの検査（?sim=1、tools/pipeline/lib/balance.mjs）が使う項目
  if (SIM) {
    window.__game.sim = {
      startMatch,
      onShot,
      computeChance,
      updateJust,
      tossApex,
      currentServer,
      CONFIG,
      ROSTER,
      CHARACTERS,
      TOWER,
      towerCpu,
      towerLevel,
      CUPS,
      ROUNDS,
      matchCoins,
      HAPPENINGS,
      happenList,
      record,
      cpuGear,
      setMy(def) {
        record.my = def ? myClean(def, CONFIG.my.total) : null;
        applyMy();
      },
    };
  }
}
