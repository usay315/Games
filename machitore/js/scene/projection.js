// 経度・緯度と、3Dの場所の変換。日本は平らな地図、世界は球の地球儀にする。
// どちらも同じ形のオブジェクトを返すので、使う側は地図の種類で書き分けなくてよい
import * as THREE from 'three';

export { triangulate, isInsideRing } from './polygon.js';

const { DEG2RAD } = THREE.MathUtils;

/**
 * 地図の上の1点の場所と向き。up・north・east は長さ1
 * @typedef {{ p: THREE.Vector3, up: THREE.Vector3, north: THREE.Vector3, east: THREE.Vector3 }} Frame
 */

/**
 * 地図の投影。経度・緯度と角度の単位は度、h は地面からの高さ。o を渡すと、結果をそこへ書きこんで返す
 * @typedef {object} Projection
 * @property {string} id
 * @property {boolean} sphere 地球儀なら true
 * @property {number} RAD 地球儀の半径。平らな地図では 0
 * @property {number} scale 駒や店の大きさの倍率
 * @property {{ lon: number, lat: number }} home 地図の全体を見るときの中心
 * @property {(lon: number, lat: number, o?: THREE.Vector3) => THREE.Vector3} up その場所の上の向き
 * @property {(lon: number, lat: number, h?: number, o?: THREE.Vector3) => THREE.Vector3} pos その場所の座標
 * @property {(lon: number, lat: number, h?: number) => Frame} frame その場所の座標と向き
 * @property {(p: THREE.Vector3) => { lon: number, lat: number }} toLL 座標から経度・緯度を求める
 * @property {{ near: number, far: number, start: number, all: number, pitch: number }} view
 *   カメラの距離の下限と上限、ふだんの距離、全体を見る距離、見下ろす角度
 */

/** @returns {Projection} */
export const createProjection = (id) => (id === 'world' ? createGlobe(id) : createFlatMap(id));

function createGlobe(id) {
  const RAD = 62;
  const up = (lon, lat, o = new THREE.Vector3()) =>
    o.set(
      Math.cos(lat * DEG2RAD) * Math.sin(lon * DEG2RAD),
      Math.sin(lat * DEG2RAD),
      Math.cos(lat * DEG2RAD) * Math.cos(lon * DEG2RAD),
    );
  return {
    id,
    sphere: true,
    RAD,
    scale: 0.62,
    home: { lon: 138, lat: 24 },
    up,
    pos: (lon, lat, h = 0, o = new THREE.Vector3()) => up(lon, lat, o).multiplyScalar(RAD + h),
    frame(lon, lat, h = 0) {
      const upward = up(lon, lat);
      const east = new THREE.Vector3(Math.cos(lon * DEG2RAD), 0, -Math.sin(lon * DEG2RAD));
      const north = new THREE.Vector3().crossVectors(upward, east);
      return { p: upward.clone().multiplyScalar(RAD + h), up: upward, north, east };
    },
    toLL(p) {
      const direction = p.clone().normalize();
      return { lon: Math.atan2(direction.x, direction.z) / DEG2RAD, lat: Math.asin(direction.y) / DEG2RAD };
    },
    view: { near: 24, far: 118, start: 40, all: 150, pitch: 56 },
  };
}

function createFlatMap(id) {
  // 緯度1度と経度1度の長さ。経度のほうは、日本あたりの緯度での縮みを掛ける
  const perLat = 11.1;
  const perLon = perLat * 0.81;
  // 座標の原点にする場所
  const originLon = 137.6;
  const originLat = 37;
  const up = new THREE.Vector3(0, 1, 0);
  const north = new THREE.Vector3(0, 0, -1);
  const east = new THREE.Vector3(1, 0, 0);
  const pos = (lon, lat, h = 0, o = new THREE.Vector3()) =>
    o.set((lon - originLon) * perLon, h, -(lat - originLat) * perLat);
  return {
    id,
    sphere: false,
    RAD: 0,
    scale: 1,
    home: { lon: 138, lat: 37 },
    up: (lon, lat, o = new THREE.Vector3()) => o.copy(up),
    pos,
    frame: (lon, lat, h = 0) => ({ p: pos(lon, lat, h), up: up.clone(), north: north.clone(), east: east.clone() }),
    toLL: (p) => ({ lon: p.x / perLon + originLon, lat: -p.z / perLat + originLat }),
    view: { near: 22, far: 170, start: 38, all: 210, pitch: 50 },
  };
}

const side = new THREE.Vector3();
const forward = new THREE.Vector3();

// 場所と向きから行列を作る。up がモデルの上（+y）、dir が前（+z）になる。
// scale は倍率か、横・縦・前後の倍率の配列
export function orientationMatrix(p, up, dir, scale = 1, target = new THREE.Matrix4()) {
  forward.copy(dir).addScaledVector(up, -dir.dot(up));
  // dir が真上か真下を向いているときは、代わりの向きを使う
  if (forward.lengthSq() < 1e-8) forward.set(up.y, up.z, up.x);
  forward.normalize();
  side.crossVectors(up, forward);
  const isUniform = typeof scale === 'number';
  const sx = isUniform ? scale : scale[0];
  const sy = isUniform ? scale : scale[1];
  const sz = isUniform ? scale : scale[2];
  // prettier-ignore
  return target.set(
    side.x * sx, up.x * sy, forward.x * sz, p.x,
    side.y * sx, up.y * sy, forward.y * sz, p.y,
    side.z * sx, up.z * sy, forward.z * sz, p.z,
    0, 0, 0, 1,
  );
}

// frame の場所から height だけ上の点を target に入れる
export const pointAbove = (frame, height, target) => target.copy(frame.p).addScaledVector(frame.up, height);

// 北から東へ angle（ラジアン）だけ回した水平の向きを target に入れる
export const directionAt = (frame, angle, target) =>
  target.copy(frame.north).multiplyScalar(Math.cos(angle)).addScaledVector(frame.east, Math.sin(angle));
