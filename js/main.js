// ゲームの入り口。部品を順番に用意してから、メインループを始める
//
// js/game/ と js/ui/ のモジュールは、読みこんだだけでは何も始めない。シーンや画面に触る準備は、ここから init 関数を呼んで行う。
// 先に作ったものを後の部品が使うので、呼ぶ順番には意味がある（たとえば initScene の前に、モデルの読みこみが終わっている必要がある）。
// トップレベルの await はこのファイルだけで使う。ほかのモジュールで使うと、Safari で読みこみが止まることがある。
import './perf.js'; // WebGL の呼び出しを数えるため、描画の準備より先に読む
import { preloadGear } from './ui/gear-popup.js';
import { exposeDebugApi } from './debug-api.js';
import { loadRoster, initPortraits } from './game/roster.js';
import { initScene, post } from './game/scene-setup.js';
import { initCamera } from './game/camera.js';
import { initPortraitLight } from './game/portrait-light.js';
import { initShotKinds } from './game/shot-kinds.js';
import { initPlayerShot } from './game/player-shot.js';
import { initHappening } from './game/happening.js';
import { initProfile, equippedGear } from './game/profile.js';
import { initMyPlayer } from './game/my-player.js';
import { initSelection } from './game/selection.js';
import { initBench } from './game/bench.js';
import { initDemoMatch } from './game/demo-match.js';
import { startLoop } from './game/loop.js';
import { initTitleLogo } from './ui/title-logo.js';
import { initButtons } from './ui/buttons.js';
import { initNavigator } from './ui/navigator.js';
import { initHints } from './ui/hints.js';
import { initGearPopup } from './ui/gear-popup.js';
import { initCharSelect } from './ui/char-select.js';
import { initPreview } from './ui/preview.js';
import { initStageSelect } from './ui/stage-select.js';
import { initTowerScreen } from './ui/tower-screen.js';
import { initCupScreen } from './ui/cup-screen.js';
import { initSurvivalScreen } from './ui/survival-screen.js';
import { initMePicker } from './ui/me-picker.js';
import { initPracticeScreen } from './ui/practice-screen.js';
import { initTutorialDialog } from './ui/tutorial-dialog.js';
import { initRewards } from './ui/rewards.js';
import { initZukanScreen } from './ui/zukan-screen.js';
import { initShopScreen } from './ui/shop-screen.js';
import { initMyScreen } from './ui/my-screen.js';
import { initCapsuleScreen } from './ui/capsule-screen.js';
import { initSettingsScreen } from './ui/settings-screen.js';
import { initHelpScreen } from './ui/help-screen.js';
import { initScreenFlow } from './ui/screen-flow.js';
import { initCoinsView } from './ui/coins-view.js';
import { initTitleScreen, openTitle } from './ui/title-screen.js';
import { initMenuScreen } from './ui/menu-screen.js';
import { initResultScreen } from './ui/result-screen.js';
import { initQuitDialog } from './ui/quit-dialog.js';
import { initVsScreen } from './ui/vs-screen.js';
import { initHud, updateHud } from './ui/hud.js';
import { initNewsView } from './ui/news-view.js';
import { initUpdateCheck } from './ui/update-check.js';

// 素材を読んで、3D の舞台を作る
initTitleLogo();
await loadRoster();
await initScene();
initShotKinds();
initPlayerShot();
initButtons();
initHappening();
initPortraits();
initNavigator();

// 保存してある記録と、えらんでいるキャラを読む
initProfile();
await initMyPlayer();
initSelection();

// 画面ごとのボタンと表示
initGearPopup();
initCharSelect();
initPreview();
initStageSelect();
initTowerScreen();
initCupScreen();
initSurvivalScreen();
initMePicker();
initPracticeScreen();
initTutorialDialog();
initHints();
initRewards();
initZukanScreen();
initShopScreen();
initMyScreen();
initCapsuleScreen();
initSettingsScreen();
initHelpScreen();
initScreenFlow();
initCoinsView();
initTitleScreen();
initMenuScreen();
initResultScreen();
initQuitDialog();

openTitle();
preloadGear(equippedGear()); // VS の画面にくつが間に合うように
post.recheck();
initBench();
initVsScreen();
initHud();
initNewsView();
initPortraitLight();
initCamera();
initDemoMatch();
initUpdateCheck();

updateHud();
exposeDebugApi();
startLoop();
