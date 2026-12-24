// 木。陸の上に散らし、季節に合わせて葉の色を変える
import * as THREE from 'three';
import { isInsideRing } from '../polygon.js';
import { orientationMatrix } from '../projection.js';
import { SEASON } from './season.js';

// 距離と緯度は度。maxPerPolygon は、陸の1つのまとまりに置く木の数の上限
const TREE_RULES = {
  flat: { density: 14, maxPerPolygon: 34, fromNode: 0.24, fromRail: 0.09, fromMountain: 0.22, pineLatitude: 40.5 },
  sphere: { density: 0.07, maxPerPolygon: 40, fromNode: 2.6, fromRail: 1.2, fromMountain: 3, pineLatitude: 46 },
};
const FROM_LANDMARK = 1.75;
const TREE_LIMIT_LATITUDE = 66; // 球の地図で、これより北と南には木を置かない
const TREELESS_SHAPE_IDS = [10, 304]; // 南極とグリーンランド
const PINE_CHANCE = 0.22;

// 春・夏・秋・冬の葉の色
const LEAF_COLORS = [
  ['#ffb3cf', '#ff9fc2', '#8fd069'],
  ['#4fb155', '#62c45f', '#3f9d50'],
  ['#ff9a3d', '#f2643d', '#ffc83d'],
  ['#dfeef6', '#f4fbff', '#b9d3c4'],
];
const PINE_COLORS = ['#3f9d62', '#4aa86a', '#38905a'];
const WARM_LATITUDE = { flat: 33.5, sphere: 28 }; // これより暖かい所の木は、一年中緑

// 返すものの setSeason で、葉の色を変える。season は SEASON の値
export function createTrees(context, clearance, mountains) {
  const { sphere, root } = context;
  const random = createRandom(7);
  const rules = sphere ? TREE_RULES.sphere : TREE_RULES.flat;
  const spots = treeSpots(context, clearance, mountains, rules, random);
  const pineSpots = [];
  const broadleafSpots = [];
  for (const spot of spots) {
    const isCold = (sphere ? Math.abs(spot.lat) : spot.lat) > rules.pineLatitude;
    if (isCold || random() < PINE_CHANCE) pineSpots.push(spot);
    else broadleafSpots.push(spot);
  }
  const broadleaves = new THREE.IcosahedronGeometry(0.42, 0).translate(0, 0.72, 0);
  const pines = new THREE.ConeGeometry(0.42, 1.05, 6).translate(0, 0.85, 0);
  const crowns = [
    { mesh: crownMesh(context, broadleaves, broadleafSpots, random), spots: broadleafSpots, isPine: false },
    { mesh: crownMesh(context, pines, pineSpots, random), spots: pineSpots, isPine: true },
  ];
  root.add(...crowns.map((crown) => crown.mesh), trunkMesh(context, [...broadleafSpots, ...pineSpots]));
  return {
    setSeason(season, month) {
      for (const { mesh, spots: crownSpots, isPine } of crowns) {
        crownSpots.forEach(({ lat }, i) => {
          const colors = leafColors({ lat, isPine, season, month, sphere });
          mesh.setColorAt(i, new THREE.Color(colors[i % colors.length]));
        });
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    },
  };
}

function leafColors({ lat, isPine, season, month, sphere }) {
  const isWarm = sphere ? Math.abs(lat) < WARM_LATITUDE.sphere : lat < WARM_LATITUDE.flat;
  if (isWarm) return LEAF_COLORS[SEASON.summer];
  const isSouthern = sphere && lat < 0;
  const localSeason = isSouthern ? (season + 2) % 4 : season;
  if (isPine) return localSeason === SEASON.winter ? LEAF_COLORS[SEASON.winter] : PINE_COLORS;
  const isAfterCherryBlossoms = !sphere && month === 5;
  return LEAF_COLORS[isAfterCherryBlossoms ? SEASON.summer : localSeason];
}

// ---------- 場所 ----------
// 種から決まる乱数。遊ぶたびに木の場所が変わらないように、Math.random は使わない
function createRandom(seed) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

function treeSpots({ mapShape, sphere }, clearance, mountains, rules, random) {
  const hasRoom = (lon, lat) =>
    !clearance.isNearLandmark(lon, lat, FROM_LANDMARK) &&
    !clearance.isNearNode(lon, lat, rules.fromNode) &&
    !clearance.isNearRail(lon, lat, rules.fromRail) &&
    !mountains.some((mountain) => Math.hypot(mountain.lon - lon, mountain.lat - lat) < rules.fromMountain);
  const spots = [];
  for (const [shapeId, polygons] of Object.entries(mapShape.areas)) {
    if (sphere && TREELESS_SHAPE_IDS.includes(Number(shapeId))) continue;
    for (const [outline] of polygons) {
      const lons = outline.map(([lon]) => lon);
      const lats = outline.map(([, lat]) => lat);
      const west = Math.min(...lons);
      const south = Math.min(...lats);
      const width = Math.max(...lons) - west;
      const height = Math.max(...lats) - south;
      const count = Math.min(rules.maxPerPolygon, Math.round(width * height * rules.density));
      for (let i = 0; i < count; i++) {
        const lon = west + random() * width;
        const lat = south + random() * height;
        const isTooCold = sphere && Math.abs(lat) > TREE_LIMIT_LATITUDE;
        if (!isTooCold && isInsideRing(lon, lat, outline) && hasRoom(lon, lat)) spots.push({ lon, lat });
      }
    }
  }
  return spots;
}

// ---------- 形 ----------
function crownMesh({ projection, scale, landTop }, geometry, spots, random) {
  const material = new THREE.MeshLambertMaterial({ flatShading: true });
  const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, spots.length));
  const matrix = new THREE.Matrix4();
  spots.forEach(({ lon, lat }, i) => {
    const { p: position, up, north, east } = projection.frame(lon, lat, landTop);
    const angle = random() * 6.3;
    const direction = north.multiplyScalar(Math.cos(angle)).addScaledVector(east, Math.sin(angle));
    orientationMatrix(position, up, direction, scale * (0.75 + random() * 0.65), matrix);
    mesh.setMatrixAt(i, matrix);
  });
  mesh.count = spots.length;
  mesh.castShadow = true;
  return mesh;
}
function trunkMesh({ projection, scale, landTop }, spots) {
  const geometry = new THREE.CylinderGeometry(0.08, 0.11, 0.42, 5).translate(0, 0.2, 0);
  const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshLambertMaterial({ color: 0x9b6b43 }), spots.length);
  const matrix = new THREE.Matrix4();
  spots.forEach(({ lon, lat }, i) => {
    const frame = projection.frame(lon, lat, landTop);
    orientationMatrix(frame.p, frame.up, frame.north, scale, matrix);
    mesh.setMatrixAt(i, matrix);
  });
  return mesh;
}
