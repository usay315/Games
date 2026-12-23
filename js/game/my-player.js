// マイせんしゅのモデルを読みこみ、キャラの一覧に加える
import { CONFIG } from '../config.js';
import { CHARACTERS } from '../characters.js';
import { makePortraits } from '../portraits.js';
import { loadModel } from '../assets.js';
import { loadMyPart } from '../myparts.js';
import { MY, MY_SLOTS, myClean, myChar } from '../mychar.js';
import { query } from '../url-params.js';
import { record } from './profile.js';
import { portraits } from './roster.js';

const MY_PLAYER = CONFIG.my;

const myModels = {}; // char.my_* → { gltf, info } | null（読んだ 体）
export const NO_MODELS = query.has('nomodels');
// 体と パーツを 読む（読みおわったら、applyMy で つける）
export function myLoad(def) {
  const L = myClean(def, MY_PLAYER.total).look;
  const id = `char.my_${L.body}`;
  const jobs = [];
  if (!NO_MODELS && !(id in myModels)) {
    jobs.push(
      loadModel(id).then(
        (m) => {
          myModels[id] = m || null;
        },
        () => {
          myModels[id] = null;
        },
      ),
    );
  }
  for (const k of MY_SLOTS) if (L[k] !== 'none') jobs.push(loadMyPart(L[k]));
  return Promise.all(jobs);
}

export function applyMy(def = record.my) {
  if (!def) {
    delete CHARACTERS[MY];
    return;
  }
  const c = myChar(def, MY_PLAYER.total);
  const m = myModels[c.modelId];
  const B = MY_PLAYER.bodies[c.myBody] || {};
  if (m) Object.assign(c, { mixamo: m, faceDY: B.faceDY, faceFar: B.faceFar });
  CHARACTERS[MY] = c;
}

export async function initMyPlayer() {
  if (record.my) {
    record.my = myClean(record.my, MY_PLAYER.total);
    await myLoad(record.my);
    applyMy();
  }
  if (record.my) Object.assign(portraits, makePortraits({ only: [MY] }));
}
