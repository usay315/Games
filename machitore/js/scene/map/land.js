// 陸：県・国ごとの色の面、県境・国境の線、湖。店を多く持つプレイヤーの色で、県・国を染める
import * as THREE from 'three';
import { triangulate } from '../projection.js';
import { addMesh, overlayMaterial, ribbonGeometry } from './ribbon.js';
import { LAND_FRAGMENT_PATCH, LAND_VERTEX_PATCH, shaderDefines } from './shaders.js';

const SPHERE_TRIANGLE_SIZE = 4; // 球では、三角形の辺をこの角度（度）より短く分けて、球の丸みに沿わせる
const NEIGHBOR_HEIGHT = 0.18; // 地図の外の陸の高さ
const UNPLAYABLE_COLOR = new THREE.Color('#e9e2cf'); // まちのデータがない国
const OUT_OF_BOARD_COLOR = new THREE.Color('#e4e0d4'); // 地方をしぼった地図で、まちがない県・国に混ぜる色
const NEIGHBOR_COLOR = new THREE.Color('#dfe6df');
const FADE_SECONDS = 0.8;

export function createLand(context) {
  const { mapShape, projection, scale, landTop, root } = context;
  const { geometry, ranges } = landGeometry(context);
  const land = addMesh(root, geometry, landMaterial(context));
  land.receiveShadow = true;
  const borders = ribbonGeometry(projection, mapShape.border, 0.2 * scale, landTop + 0.02);
  addMesh(root, borders, overlayMaterial({ color: 0xffffff, opacity: 0.6 }), 1);
  if (mapShape.lakes.length) {
    addMesh(root, lakeGeometry(context), new THREE.MeshBasicMaterial({ color: 0x4fb9ee, side: THREE.DoubleSide }));
  }
  return { ranges, ...createAreaPainter(geometry.attributes.color, ranges) };
}

// ---------- 形と色 ----------
// ranges は、県・国ごとの頂点の範囲（from 以上 to 未満）と元の色
function landGeometry(context) {
  const { board, mapData, mapShape, projection, sphere, landTop } = context;
  const positions = [];
  const normals = [];
  const colors = [];
  const latitudes = [];
  const addTriangles = ({ pts: points, tris: triangles }, height, color) => {
    for (const index of triangles.flat()) {
      const [lon, lat] = points[index];
      const { x, y, z } = projection.pos(lon, lat, height);
      const radius = Math.hypot(x, y, z);
      positions.push(x, y, z);
      if (sphere) normals.push(x / radius, y / radius, z / radius);
      else normals.push(0, 1, 0);
      colors.push(color.r, color.g, color.b);
      latitudes.push(lat);
    }
  };

  const regionColors = new Map(mapData.regions.map((region) => [region.id, new THREE.Color(region.color)]));
  const areasWithTowns = new Set(Object.values(board.towns).map((town) => town.area));
  const ranges = {};
  for (const [shapeId, polygons] of Object.entries(mapShape.areas)) {
    const area = mapData.areas.find(({ geo }) => String(geo) === shapeId);
    const color = areaColor(Number(shapeId), area && regionColors.get(area.region));
    if (area && board.regions && !areasWithTowns.has(area.id)) color.lerp(OUT_OF_BOARD_COLOR, 0.75);
    const from = latitudes.length;
    for (const polygon of polygons) {
      addTriangles(triangulate(polygon, sphere ? SPHERE_TRIANGLE_SIZE : 0), landTop, color);
    }
    if (area) ranges[area.id] = { from, to: latitudes.length, base: color };
  }
  for (const ring of mapShape.around) addTriangles(triangulate([ring], 0), NEIGHBOR_HEIGHT, NEIGHBOR_COLOR);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('aLatitude', new THREE.Float32BufferAttribute(latitudes, 1));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return { geometry, ranges };
}

// 地方の色を少しずつずらして、隣の県・国と見分けられるようにする
function areaColor(shapeId, regionColor = UNPLAYABLE_COLOR) {
  const variation = (Math.sin(shapeId * 12.9898) * 43758.5453) % 1; // -1〜1。番号ごとにいつも同じ
  const { h, s, l } = regionColor.getHSL({});
  return new THREE.Color().setHSL(
    (h + variation * 0.035 + 1) % 1,
    Math.min(1, s * (0.82 + Math.abs(variation) * 0.28)),
    Math.min(0.86, l + variation * 0.07),
  );
}

function landMaterial({ sphere, seasonUniforms }) {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  material.defines = shaderDefines(sphere);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, seasonUniforms);
    shader.vertexShader = replaceLines(shader.vertexShader, LAND_VERTEX_PATCH);
    shader.fragmentShader = replaceLines(shader.fragmentShader, LAND_FRAGMENT_PATCH);
  };
  return material;
}
const replaceLines = (source, replacements) =>
  Object.entries(replacements).reduce((result, [line, code]) => result.replace(line, code), source);

function lakeGeometry({ mapShape, projection, sphere, landTop }) {
  const positions = [];
  for (const ring of mapShape.lakes) {
    const closedRing = [...ring, ring[0]];
    const { pts: points, tris: triangles } = triangulate([closedRing], sphere ? SPHERE_TRIANGLE_SIZE : 0);
    for (const index of triangles.flat()) positions.push(...projection.pos(...points[index], landTop + 0.03));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return geometry;
}

// ---------- 染める ----------
function createAreaPainter(colorAttribute, ranges) {
  const fades = [];
  const fill = ({ from, to }, color) => {
    for (let i = from; i < to; i++) colorAttribute.setXYZ(i, color.r, color.g, color.b);
    colorAttribute.needsUpdate = true;
  };
  return {
    // color が null なら、元の色に戻す。amount は染める濃さ（0〜1）
    paint(areaId, color, amount = 0.62, now = false) {
      const range = ranges[areaId];
      if (!range) return;
      const target = range.base.clone();
      if (color) target.lerp(new THREE.Color(color), amount);
      if (now) {
        fill(range, target);
        return;
      }
      const start = new THREE.Color().fromBufferAttribute(colorAttribute, range.from);
      fades.push({ range, start, target, progress: 0 });
    },
    update(dt) {
      for (const fade of fades) {
        fade.progress = Math.min(1, fade.progress + dt / FADE_SECONDS);
        fill(fade.range, fade.start.clone().lerp(fade.target, fade.progress));
      }
      for (let i = fades.length - 1; i >= 0; i--) if (fades[i].progress >= 1) fades.splice(i, 1);
    },
  };
}
