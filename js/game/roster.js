// 3Dモデルの読みこみと、キャラの一覧・顔写真
import { setRacketModel } from '../avatar.js';
import { CHARACTERS } from '../characters.js';
import { makePortraits } from '../portraits.js';
import { loadModels, preloadPBR } from '../assets.js';
import { query } from '../url-params.js';

// キャラ：ふだんは骨と動きの入ったモデル（js/characters.js の modelId。いまは10人とも）。ないキャラは手づくりの仮の見た目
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
export let MODELS; // 質感の KTX2（VS-1d）も いっしょに
export const ROSTER = Object.keys(CHARACTERS); // キャラ選びに出すキャラ
export let portraits; // キャラの顔と全身の絵：{ yu: { face, body } }（js/portraits.js）

export async function loadRoster() {
  [MODELS] = await Promise.all([
    query.has('nomodels') ? {} : loadModels([...MODEL_IDS, ...CHAR_IDS]),
    preloadPBR(['tex.court', 'tex.apron', 'tex.grass']),
  ]);
  for (const c of Object.values(CHARACTERS)) {
    if (MODELS[c.modelId]) c[c.body === 'ghost' ? 'ghostModel' : 'mixamo'] = MODELS[c.modelId];
  } // おばけは 骨なしの体（js/avatar.js）
  setRacketModel(MODELS['prop.racket']); // Tripo のラケット（読めなかったときは手づくり）
}

// 顔の絵は描画の準備（initScene）ができてから作る
export function initPortraits() {
  portraits = makePortraits({ only: ROSTER });
}
