// 3Dの部品どうしで共有するもの。stage.js が最初に1つ作り、各部品の createXxx(context) に渡す
import * as THREE from 'three';
import { createAnimation } from './animation.js';
import { createMap } from './map.js';
import { getRenderer } from './renderer.js';

/**
 * @typedef {object} StageContext
 * @property {HTMLCanvasElement} canvas
 * @property {object} game createGame() の返り値。3Dの側からは読むだけで、書きかえない
 * @property {object} state 対戦の状態（game.state）
 * @property {object} board 盤（game.board）
 * @property {THREE.WebGLRenderer} renderer
 * @property {boolean} low いちばん軽い画質（?q=low）なら true
 * @property {THREE.Scene} scene
 * @property {THREE.PerspectiveCamera} camera
 * @property {object} map 地図の3D（map.js の createMap の返り値）
 * @property {import('./projection.js').Projection} projection
 * @property {boolean} isGlobe 世界の地図（地球儀）なら true
 * @property {number} unit 駒や店の大きさの単位。地球儀では小さくする
 * @property {ReturnType<typeof createAnimation>} animation
 * @property {(node: number) => string} vehicleKindAt そのマスでの乗りものの種類（rail・ship・air など）
 * @property {(node: number) => number} altitudeAt そのマスでの乗りものの高さ（地面から）
 */

/** @returns {Promise<StageContext>} */
export async function createStageContext(canvas, game, mapData, { url, font }) {
  const { state, board } = game;
  const { renderer, low } = getRenderer(canvas);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 1, 1600);
  const map = await createMap(board, mapData, scene, { url, font });
  const projection = map.geo;
  const unit = projection.scale;

  const vehicleKindAt = (node) => (board.nodes[node].kind === 'town' ? 'rail' : board.nodes[node].type);
  const heights = { air: 1.7 * unit, ship: 0.12 * unit };
  const altitudeAt = (node) => heights[vehicleKindAt(node)] ?? 0.34 * unit;

  return {
    canvas,
    game,
    state,
    board,
    renderer,
    low,
    scene,
    camera,
    map,
    projection,
    isGlobe: projection.sphere,
    unit,
    animation: createAnimation(),
    vehicleKindAt,
    altitudeAt,
  };
}
