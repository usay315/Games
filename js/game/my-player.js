// マイせんしゅのモデルを読みこみ、キャラの一覧（CHARACTERS）に加える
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

// 読みこんだ体。'char.my_*' → { gltf, info }。読めなかったものは null にして、もう一度読まない
const myModels = {};
export const NO_MODELS = query.has('nomodels');
// def の見た目に必要な体とパーツを読む。キャラへの反映は、読みおわってから applyMy で行う
export function myLoad(def) {
  const { look } = myClean(def, MY_PLAYER.total);
  const id = `char.my_${look.body}`;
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
  for (const k of MY_SLOTS) if (look[k] !== 'none') jobs.push(loadMyPart(look[k]));
  return Promise.all(jobs);
}

// マイせんしゅをキャラの一覧に加える。def が null なら一覧から外す。
// 体のモデルがまだないときは、手づくりの体で表示する
export function applyMy(def = record.my) {
  if (!def) {
    delete CHARACTERS[MY];
    return;
  }
  const char = myChar(def, MY_PLAYER.total);
  const model = myModels[char.modelId];
  const body = MY_PLAYER.bodies[char.myBody] || {};
  if (model) Object.assign(char, { mixamo: model, faceDY: body.faceDY, faceFar: body.faceFar });
  CHARACTERS[MY] = char;
}

// 保存したマイせんしゅがあれば、モデルを読んで一覧に加え、顔の絵を作る
export async function initMyPlayer() {
  if (record.my) {
    record.my = myClean(record.my, MY_PLAYER.total);
    await myLoad(record.my);
    applyMy();
  }
  if (record.my) Object.assign(portraits, makePortraits({ only: [MY] }));
}
