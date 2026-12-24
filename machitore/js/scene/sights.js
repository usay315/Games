// 観光の店の型の一覧と、店のほかにまちに建つ建物の入口。作り方は sights/ の下にある
// 型は店と同じく { body, tint } を返す。tint は、持ち主の色で塗る白い部分
// 大きさは店（models/shops.js）と同じで、前は +z。いつも南の上から見る前提で作る
// 型の見た目・三角形の数・どの店がどの型になるかは、tools/machitore/sights.html で確かめる
import { castle, museum, other, ruins, stadium, temple, tower } from './sights/buildings.js';
import { animal, festival, park } from './sights/leisure.js';
import { beach, boat, mountain, onsen, snow } from './sights/nature.js';

// 店の型は sightType(店の絵文字, 店の名前) で選ぶ
export const SIGHT_GEOMETRIES = {
  tower,
  castle,
  temple,
  ruins,
  museum,
  stadium,
  festival,
  park,
  animal,
  beach,
  boat,
  onsen,
  mountain,
  snow,
  other,
};
export { sightType } from './sights/sight-type.js';
export { capsuleShopGeometry } from './sights/capsule-shop.js';
export { dreamTowerGeometry, dreamTowerSiteGeometry } from './sights/dream-tower.js';
export { myStationGeometry } from './sights/my-station.js';
