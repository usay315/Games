// 3D モデルの読みこみと、キャラの一覧・顔の絵
import { setRacketModel } from '../avatar.js';
import { CHARACTERS } from '../characters.js';
import { makePortraits } from '../portraits.js';
import { loadModels, preloadPBR } from '../assets.js';
import { query } from '../url-params.js';

// 起動時に読む、コートまわりのモデル。キャラのモデルは js/characters.js の modelId から集める
const MODEL_IDS = [
  'tree.round',
  'tree.tall',
  'tree.pine',
  'tree.palm',
  'tree.birch',
  'tree.shrub',
  'prop.umpire_chair',
  'prop.bench',
  'prop.light_tower',
  'prop.scoreboard',
  'prop.ball_basket',
  'prop.racket',
  'crowd.kid',
  'crowd.woman',
  'crowd.man',
  'crowd.grandpa',
  'crowd.flag',
];
const CHAR_IDS = Object.values(CHARACTERS)
  .map((c) => c.modelId)
  .filter(Boolean);
// モデルの id → { gltf, info }。読めなかったものは null
export let MODELS;
// キャラ選びに並べるキャラ。マイせんしゅは後から加わるので、ここには入らない
export const ROSTER = Object.keys(CHARACTERS);
// キャラの顔と全身の絵。{ yu: { face, body } }
export let portraits;

// モデルとコートの質感を読み、キャラに割りあてる。モデルがないキャラは、手づくりの形で表示する
export async function loadRoster() {
  [MODELS] = await Promise.all([
    query.has('nomodels') ? {} : loadModels([...MODEL_IDS, ...CHAR_IDS]),
    preloadPBR(['tex.court', 'tex.apron', 'tex.grass']),
  ]);
  for (const c of Object.values(CHARACTERS)) {
    // おばけのモデルには骨がないので、動かし方の違う ghostModel として持たせる
    if (MODELS[c.modelId]) c[c.body === 'ghost' ? 'ghostModel' : 'mixamo'] = MODELS[c.modelId];
  }
  setRacketModel(MODELS['prop.racket']);
}

// 顔の絵は 3D で描いて作るので、描画の準備（initScene）のあとに呼ぶ
export function initPortraits() {
  portraits = makePortraits({ only: ROSTER });
}
