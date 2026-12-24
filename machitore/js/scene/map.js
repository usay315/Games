// 地図の3D表示。陸・海・線路・マス・名札・山・木を組み立てて、舞台（stage.js）が使う操作を返す。部品は map/ の下にある
import * as THREE from 'three';
import { createProjection } from './projection.js';
import { createClearance } from './map/clearance.js';
import { createCoast } from './map/coast.js';
import { createEdgeLines } from './map/edge-lines.js';
import { createLabels } from './map/labels.js';
import { createLand } from './map/land.js';
import { createLandmarkSpots } from './map/landmark-spots.js';
import { createMountains } from './map/mountains.js';
import { createNodes } from './map/nodes.js';
import { createSea } from './map/sea.js';
import { createSeason } from './map/season.js';
import { addSky } from './map/sky.js';
import { createTrees } from './map/trees.js';

// このファイルに付いた ?v= を地形のデータにも付け、古いデータが使い回されるのを防ぐ
const VERSION_QUERY = new URL(import.meta.url).search;
const LABEL_FONT = "'MT Head', sans-serif"; // 名札とマスの印の書体
const LAND_HEIGHT = 0.55; // 縮尺1のときの、海面から陸の上の面までの高さ

export async function createMap(board, mapData, scene) {
  const context = await createContext(board, mapData);
  const { projection, sphere, landTop, lineHeights, root, time } = context;
  scene.add(root);

  const land = createLand(context);
  const coast = createCoast(context);
  const sea = createSea(context);
  if (sphere) addSky(context);
  const edgeLines = createEdgeLines(context);

  const nodeHeight = (node) => (node.kind === 'town' ? landTop : lineHeights[node.type]);
  const nodeFrames = board.nodes.map((node) => projection.frame(node.lon, node.lat, nodeHeight(node)));
  const nodes = createNodes(context, nodeFrames);
  const labels = createLabels(context, nodeFrames);

  const landmarkSpots = createLandmarkSpots(context, nodeFrames);
  const clearance = createClearance(context, landmarkSpots);
  const mountains = createMountains(context, clearance);
  const trees = createTrees(context, clearance, mountains);
  const season = createSeason(context, sea, trees);

  return {
    geo: projection,
    TOP: landTop,
    marks: landmarkSpots,
    nodeFrame: nodeFrames,
    nodeH: nodeHeight,
    ranges: land.ranges,
    paint: land.paint,
    planNodes: nodes.planNodes,
    putDisc: nodes.putDisc,
    showLine: edgeLines.showLine,
    season: season.setMonth,
    labels: labels.mesh,
    labelSize: labels.setZoom,
    focusLabels: labels.focus,
    update(dt, cameraPosition, cameraDistance) {
      time.value += dt;
      season.update(dt);
      coast.update();
      sea.update(cameraPosition, cameraDistance);
      land.update(dt);
    },
  };
}

// 地図の部品が共通で使うもの
async function createContext(board, mapData) {
  const projection = createProjection(board.id);
  const { sphere, scale } = projection;
  const response = await fetch(new URL(`../../data/geo-${board.id}.json${VERSION_QUERY}`, import.meta.url));
  const landTop = LAND_HEIGHT * scale;
  return {
    board,
    mapData,
    mapShape: await response.json(), // 陸・海岸・境・湖の形（tools/machitore/build-geo.mjs が作る）
    projection,
    sphere,
    scale,
    font: LABEL_FONT,
    root: new THREE.Group(),
    landTop,
    lineHeights: { rail: landTop + 0.05, ship: 0.09, air: landTop + 0.09 },
    // 複数のシェーダーが共有する値
    time: { value: 0 },
    seasonUniforms: {
      uSnowNorth: { value: 0 },
      uSnowSouth: { value: 0 },
      uAutumnNorth: { value: 0 },
      uAutumnSouth: { value: 0 },
    },
  };
}
