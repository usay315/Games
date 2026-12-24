// 名所40か所の3D。形は landmarks/ の地方別のファイルにあり、このファイルは一覧と、まとめた形・材質を渡す
//
// 名所の足し方
// 1. landmarks/ の地方のファイルに、まちの id と同じ名前の関数を書く。戻り値は、色を付けた部品（part）の配列
// 2. 下の LANDMARK_GEOMETRIES に足す
// 3. data/ の landmarks に、置き場所と説明の文を足す
// 4. node tools/machitore/assets.mjs landmarks で、クイズやずかんに使う写真（img/lm_*.webp）を作る
//
// 形の決まり
// 原点は足もとの中央で、地面は y=0。カメラのある手前が +z
// 足もとの半径は約1.5にする。高さは1〜3くらい、高い塔でも5.6まで
// 三角形は、1か所3000個以下を目安にする
// 部品は1つの形にまとめて描く。色は頂点に入れ、画像は使わない
import * as THREE from 'three';
import { antananarivo, cairo, capetown, livingstone } from './landmarks/africa.js';
import { fukui, matsumoto, takayama, tateyama } from './landmarks/chubu.js';
import { hiroshima, izumo } from './landmarks/chugoku.js';
import { beijing, xian } from './landmarks/east-asia.js';
import { aizuwakamatsu, hakodate, sapporo, yamagata } from './landmarks/hokkaido-tohoku.js';
import { nikko, tokyo } from './landmarks/kanto.js';
import { himeji, kyoto, nara } from './landmarks/kinki.js';
import { kagoshima, nagasaki, yakushima } from './landmarks/kyushu.js';
import { mexicocity, newyork, sanfrancisco } from './landmarks/north-america.js';
import { amsterdam, london, reykjavik } from './landmarks/north-europe.js';
import { matsuyama, miyoshi } from './landmarks/shikoku.js';
import { cusco, easterisland, sydney } from './landmarks/south-america-oceania.js';
import { athens, paris, rome } from './landmarks/south-europe.js';
import { cappadocia, newdelhi } from './landmarks/south-west-asia.js';
import { mergeParts } from './shapes.js';

// まちの id → 部品の配列を返す関数。写真を撮る道具は、この順に全部を作る
export const LANDMARK_GEOMETRIES = {
  hakodate,
  yamagata,
  tokyo,
  fukui,
  himeji,
  hiroshima,
  miyoshi,
  kagoshima,
  sapporo,
  aizuwakamatsu,
  nikko,
  takayama,
  nara,
  izumo,
  matsuyama,
  nagasaki,
  beijing,
  paris,
  cairo,
  newyork,
  easterisland,
  sydney,
  cusco,
  london,
  kyoto,
  matsumoto,
  tateyama,
  yakushima,
  rome,
  athens,
  sanfrancisco,
  amsterdam,
  livingstone,
  mexicocity,
  newdelhi,
  cappadocia,
  antananarivo,
  xian,
  capetown,
  reykjavik,
};

// 煙や湯気が出る位置 [x, y, z]。煙は stage.js が動かす
export const SMOKE_POINTS = { kagoshima: [0, 1.62, 0], reykjavik: [0.05, 1.75, 0] };

const geometryCache = {};

// 1つにまとめた名所の形。2回目からは同じものを返すので、呼ぶ側で形を書きかえない
export function landmarkGeometry(id) {
  geometryCache[id] ??= mergeParts(LANDMARK_GEOMETRIES[id]());
  return geometryCache[id];
}

// 名所の材質。glow は、カメラの側が影で暗くなりすぎないように、自分の色で光らせる強さ（0 なら光らない）
export function landmarkMaterial(glow = 0) {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
  if (glow > 0) {
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * ${glow.toFixed(2)};`,
      );
    };
  }
  return material;
}
