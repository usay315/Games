// タイトルとメニューの後ろで回る地球。だれも動かない対戦を1つ作り、3D の舞台をそのまま使って見せる
import { createGame } from './rules/engine.js';
import { STAGE_OPTIONS } from './scene/stage-options.js';
import { createStage } from './scene/stage.js';
import { loadMapData } from './ui/screens/screen-base.js';

const START_LONGITUDE = 132; // 日本が正面に来る経度
const DEGREES_PER_SECOND = 3.2;
const MAX_FRAME_SECONDS = 0.1; // コマが飛んでも、回りすぎないようにする
const CAMERA_PITCH = 62;
// 縦に長い画面では、地球が横にはみ出さないようにカメラを離す
const CAMERA_DISTANCE = { landscape: 158, portrait: 190 };

// 地球の上に店が並んで見えるように、3つに1つの店を4人の色に塗り分ける
function decorateShops(game) {
  game.state.shops.forEach((shop, index) => {
    if (index % 3 !== 0) return;
    shop.o = index % 4;
    shop.l = 1;
  });
}

function spin(stage) {
  let longitude = START_LONGITUDE;
  let lastTime = 0;
  stage.look({ lon: longitude, lat: 26 }, { dist: CAMERA_DISTANCE.landscape, pitch: CAMERA_PITCH, now: true });
  stage.handlers.onFrame = (time) => {
    longitude += Math.min(MAX_FRAME_SECONDS, time - lastTime) * DEGREES_PER_SECOND;
    lastTime = time;
    if (longitude > 180) longitude -= 360;
    const dist = innerWidth < innerHeight ? CAMERA_DISTANCE.portrait : CAMERA_DISTANCE.landscape;
    stage.look({ lon: longitude, lat: 24 }, { dist, pitch: CAMERA_PITCH, k: 3 });
  };
}

export function createTitleGlobe(canvas) {
  let stage = null;

  async function start() {
    if (stage) return;
    const mapData = await loadMapData('world');
    const game = createGame(mapData, { years: 1, seed: 7, pest: 'off', players: [{ char: 'yu', name: '' }] });
    game.apply({ type: 'start' });
    decorateShops(game);
    stage = await createStage(canvas, game, mapData, STAGE_OPTIONS);
    stage.map.labels.visible = false;
    stage.setPest(-1);
    stage.setOffset(-0.1);
    spin(stage);
  }

  function stop() {
    stage?.dispose();
    stage = null;
  }

  return { start, stop, getStage: () => stage };
}
