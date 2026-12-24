// カメラ。見る場所・距離・角度の目標を決めると、毎フレーム少しずつ近づく。
// 画面の点と3Dの場所の対応も、ここで計算する
import * as THREE from 'three';
import { pointAbove } from './projection.js';

const { clamp, degToRad } = THREE.MathUtils;

// 幅÷高さがこれより小さい画面を、縦長とみなす
export const PORTRAIT_ASPECT = 0.8;
// 目標へ近づく速さ。大きいほど速い
const FOLLOW_SPEED = 4.2;
const DRAG_FOLLOW_SPEED = 14;
// 目標へ近づける値のうち、数値のもの
const NUMBER_KEYS = ['distance', 'pitch', 'offset', 'shiftX', 'shiftY'];

export function createCameraControl(context, lighting) {
  const { canvas, camera, map, projection, isGlobe, unit, animation } = context;
  const range = projection.view;

  // 今の値と、その目標。offset は見る所を画面の縦にずらす量（距離に対する割合）、
  // shiftX・shiftY は画面の中心をずらす量（画面の幅と高さに対する割合）
  const current = {
    center: new THREE.Vector3(),
    distance: range.start,
    pitch: range.pitch,
    offset: 0,
    shiftX: 0,
    shiftY: 0,
  };
  const target = { ...current, center: new THREE.Vector3() };
  let followSpeed = FOLLOW_SPEED;
  // 見ている所の上・北・東の向き
  let axes = projection.frame(projection.home.lon, projection.home.lat);
  const lookPoint = new THREE.Vector3();
  const lastPosition = new THREE.Vector3();
  let isMoving = false;

  // place（座標か { lon, lat }）を見る。k は近づく速さ、now が true なら動きなしで移る
  function look(place, { dist, pitch, now, k } = {}) {
    if (place.isVector3) target.center.copy(place);
    else projection.pos(place.lon, place.lat, 0, target.center);
    if (dist) target.distance = clamp(dist, range.near * 0.6, range.far * 1.6);
    if (pitch) target.pitch = pitch;
    followSpeed = k || FOLLOW_SPEED;
    if (now) {
      current.center.copy(target.center);
      current.distance = target.distance;
      current.pitch = target.pitch;
    }
  }

  // nodes のマスが全部入るように見る。min・max は距離の範囲
  function fit(nodes, { pad = 1.25, max = range.far, min = range.start * 0.8, k } = {}) {
    const middle = new THREE.Vector3();
    nodes.forEach((node) => middle.add(map.nodeFrame[node].p));
    middle.divideScalar(nodes.length);
    if (isGlobe) middle.normalize().multiplyScalar(projection.RAD);
    const radius = Math.max(0, ...nodes.map((node) => map.nodeFrame[node].p.distanceTo(middle)));
    look(middle, {
      dist: clamp((radius * 2.3 * pad) / Math.min(1, camera.aspect), min, max),
      pitch: Math.min(68, range.pitch + 10),
      k,
    });
  }

  function moveTowardTarget(dt) {
    const rate = 1 - Math.exp(-dt * followSpeed * Math.max(1, animation.speed * 0.7));
    current.center.lerp(target.center, rate);
    for (const key of NUMBER_KEYS) current[key] += (target[key] - current[key]) * rate;
    if (isGlobe) {
      // 地球の反対側へ向かうとき、中心の近くを通ると向きが決まらないので、目標まで一気に移る
      if (current.center.lengthSq() < 1) current.center.copy(target.center);
      current.center.normalize().multiplyScalar(projection.RAD);
    }
  }

  function placeCamera() {
    const { lon, lat } = projection.toLL(current.center);
    axes = projection.frame(lon, lat);
    const pitch = degToRad(current.pitch);
    // 縦長の画面では、横がせまい分だけ離れる
    const distance = current.distance * (camera.aspect < PORTRAIT_ASPECT ? 1.25 : 1);
    camera.position
      .copy(current.center)
      .addScaledVector(axes.up, Math.sin(pitch) * distance)
      .addScaledVector(axes.north, -Math.cos(pitch) * distance);
    camera.up.copy(axes.north).multiplyScalar(0.6).add(axes.up);
    lookPoint.copy(current.center).addScaledVector(axes.north, -distance * 0.03 + current.offset * distance);
    camera.lookAt(lookPoint);
    camera.near = Math.max(0.5, distance * 0.05);
    camera.far = isGlobe ? 900 : distance * 6 + 300;
    // どちらも、中で projectionMatrix を計算しなおす
    if (Math.abs(current.shiftX) + Math.abs(current.shiftY) > 0.002) {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      camera.setViewOffset(width, height, current.shiftX * width, current.shiftY * height, width, height);
    } else {
      camera.clearViewOffset();
    }
    lighting.follow(current.center, axes, distance);
  }

  function update(dt) {
    moveTowardTarget(dt);
    placeCamera();
    isMoving = camera.position.distanceToSquared(lastPosition) > (current.distance * 0.0006) ** 2;
    lastPosition.copy(camera.position);
  }

  // ---------- 指での操作 ----------

  // 画面の上で dx・dy（px）だけ引っぱった分、見る場所を動かす
  function pan(dx, dy) {
    const perPixel = (current.distance * 1.35) / canvas.clientHeight;
    const eastward = -dx * perPixel;
    const northward = dy * perPixel * 1.15;
    const { center } = target;
    if (isGlobe) {
      const place = projection.toLL(center);
      // 地面の長さ1が何度にあたるか。57.3 は 180/π、0.01745 は π/180
      const degreesPerUnit = 57.3 / projection.RAD;
      const lat = clamp(place.lat + northward * degreesPerUnit, -70, 74);
      const lon = place.lon + (eastward * degreesPerUnit) / Math.max(0.3, Math.cos(lat * 0.01745));
      projection.pos(lon, lat, 0, center);
    } else {
      center.x = clamp(center.x + eastward, -150, 90);
      center.z = clamp(center.z - northward, -110, 160);
    }
    followSpeed = DRAG_FOLLOW_SPEED;
  }

  function zoomTo(distance) {
    target.distance = clamp(distance, range.near * 0.7, range.far * 1.35);
  }

  // ---------- 画面の点と3Dの場所 ----------

  const projected = new THREE.Vector3();
  const toCamera = new THREE.Vector3();

  // place（マスの番号か、p・up を持つ場所）から height だけ上の点の、画面での位置（px）。
  // back はカメラの後ろにあるか、on は画面の中に見えているか
  function project(place, height = 0) {
    const frame = typeof place === 'number' ? map.nodeFrame[place] : place;
    // 地球儀では、裏側にある点は見えない
    const isFacing = !isGlobe || toCamera.copy(camera.position).sub(frame.p).normalize().dot(frame.up) > 0.08;
    pointAbove(frame, height * unit, projected).project(camera);
    return {
      x: (projected.x * 0.5 + 0.5) * canvas.clientWidth,
      y: (-projected.y * 0.5 + 0.5) * canvas.clientHeight,
      back: projected.z >= 1,
      on: isFacing && projected.z < 1 && Math.abs(projected.x) < 1.1 && Math.abs(projected.y) < 1.1,
    };
  }

  // items のうち、画面の点(x, y)にいちばん近いもの。maxDistance（px）より遠ければ null。
  // toScreen は、項目を project() の結果に変える関数
  function pickClosest(x, y, items, toScreen, maxDistance) {
    let closest = null;
    let closestDistance = maxDistance;
    for (const item of items) {
      const point = toScreen(item);
      const distance = Math.hypot(point.x - x, point.y - y);
      if (point.on && distance < closestDistance) {
        closest = item;
        closestDistance = distance;
      }
    }
    return closest;
  }

  return {
    look,
    fit,
    update,
    pan,
    zoomTo,
    project,
    pickClosest,
    nearestNode: (x, y, nodes, maxDistance = 46) => pickClosest(x, y, nodes, (node) => project(node), maxDistance),
    // 動いている駒を追う
    follow(position, speed) {
      target.center.copy(position);
      followSpeed = speed;
    },
    setOffset(value) {
      target.offset = value;
    },
    setShift(x, y) {
      target.shiftX = x;
      target.shiftY = y;
    },
    isMoving: () => isMoving,
    get axes() {
      return axes;
    },
    get center() {
      return current.center;
    },
    get distance() {
      return current.distance;
    },
    get targetDistance() {
      return target.distance;
    },
  };
}
