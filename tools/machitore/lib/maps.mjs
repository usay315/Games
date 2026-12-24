// 地図のデータの一覧。キーは mapData.id と同じ
import japan from '../../../machitore/data/japan.js';
import world from '../../../machitore/data/world.js';

export const MAPS = { japan, world };

// 名前から地図のデータを返す。名前を間違えたときは、使える名前を並べて止める
export function mapById(id) {
  if (!Object.hasOwn(MAPS, id)) throw new Error(`地図の名前は ${Object.keys(MAPS).join('・')} のどれか：${id}`);
  return MAPS[id];
}
