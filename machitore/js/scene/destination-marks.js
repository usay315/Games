// 行ける所の印（足もとの輪と、その上の矢印）と、選んだ行き先までの道の線
import * as THREE from 'three';
import { pointBetween } from '../rules/board.js';
import { starGeometry } from './models.js';
import { directionAt, orientationMatrix, pointAbove } from './projection.js';

const { clamp } = THREE.MathUtils;

const MAX_MARKS = 90;
const MAX_DOTS = 200;
// 道の線の、1マスあたりの点の数
const DOTS_PER_STEP = 4;
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);
const COLORS = { goal: '#ff3d6e', town: '#ff8a1f', square: '#ffffff', best: '#ffd23f' };

export function createDestinationMarks(context, cameraControl) {
  const { game, state, board, scene, map, projection, isGlobe, unit, altitudeAt } = context;

  const rings = new THREE.InstancedMesh(
    new THREE.RingGeometry(1.15, 1.6, 28).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide }),
    MAX_MARKS,
  );
  rings.count = 0;
  rings.frustumCulled = false;
  rings.renderOrder = 6;
  scene.add(rings);

  const arrows = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.5, 0.8, 4).rotateX(Math.PI),
    new THREE.MeshLambertMaterial({ emissive: 0x333333 }),
    MAX_MARKS,
  );
  arrows.count = 0;
  arrows.frustumCulled = false;
  scene.add(arrows);

  // おすすめの行き先に、矢印の代わりに出す星
  const bestStar = new THREE.Mesh(
    starGeometry(1.05, 0.48, 0.3),
    new THREE.MeshLambertMaterial({ color: 0xffd23f, emissive: 0x6b4a00 }),
  );
  bestStar.visible = false;
  bestStar.matrixAutoUpdate = false;
  scene.add(bestStar);

  const dots = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.26, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xffe14d }),
    MAX_DOTS,
  );
  dots.count = 0;
  dots.frustumCulled = false;
  dots.renderOrder = 7;
  scene.add(dots);

  // 行ける所。n がマス、town がまちかどうか
  let destinations = [];
  let bestNode = -1;
  let selectedNode = -1;

  function colorOf({ n: node, town: isTown }) {
    if (node === state.goal && game.goalKnown()) return COLORS.goal;
    return isTown ? COLORS.town : COLORS.square;
  }

  // 行ける所 list（{ n, town } の配列）に印を出す。空なら消す。best はおすすめの行き先のマス
  function setMarks(list, best) {
    destinations = list;
    bestNode = best ?? -1;
    bestStar.visible = bestNode >= 0 && list.length > 0;
    rings.count = list.length;
    arrows.count = list.length;
    list.forEach((destination, i) => {
      const color = new THREE.Color(colorOf(destination));
      rings.setColorAt(i, color);
      arrows.setColorAt(i, destination.n === best ? new THREE.Color(COLORS.best) : color);
    });
    if (rings.instanceColor) {
      rings.instanceColor.needsUpdate = true;
      arrows.instanceColor.needsUpdate = true;
    }
    if (!list.length) {
      selectedNode = -1;
      dots.count = 0;
    }
  }

  const position = new THREE.Vector3();
  const facing = new THREE.Vector3();
  const matrix = new THREE.Matrix4();

  // from のマスから path のマスを順に通る線を引く。path が null なら消す
  function setPath(from, path) {
    selectedNode = path ? path.at(-1) : -1;
    let count = 0;
    let previous = from;
    for (const next of path ?? []) {
      const altitude = altitudeAt(previous);
      const rise = altitudeAt(next) - altitude;
      for (let i = 1; i <= DOTS_PER_STEP && count < MAX_DOTS; i++) {
        const point = pointBetween(board.nodes[previous], board.nodes[next], i / DOTS_PER_STEP, isGlobe);
        const height = altitude + (rise * i) / DOTS_PER_STEP;
        projection.pos(point.lon, point.lat, map.TOP + 0.35 * unit + height * 0.3, position);
        dots.setMatrixAt(count, matrix.makeScale(unit, unit, unit).setPosition(position));
        count++;
      }
      previous = next;
    }
    dots.count = count;
    dots.instanceMatrix.needsUpdate = true;
  }

  function update(time) {
    if (!destinations.length) return;
    // 遠くから見ているときも見つけやすいように、カメラの距離に合わせて大きくする
    const size = unit * clamp(cameraControl.distance / 52, 0.95, 1.75);
    const pulse = 1 + Math.sin(time * 5) * 0.09;
    destinations.forEach(({ n: node, town: isTown }, i) => {
      const frame = map.nodeFrame[node];
      const isSelected = node === selectedNode;
      const ringScale = size * pulse * (isTown ? 1.18 : 0.8) * (isSelected ? 1.3 : 1);
      // 空路のマスでは、輪を少し高くする
      pointAbove(frame, (altitudeAt(node) > 1 ? 0.4 : 0.36) * unit, position);
      rings.setMatrixAt(i, orientationMatrix(position, frame.up, frame.north, ringScale, matrix));
      if (node === bestNode) {
        arrows.setMatrixAt(i, HIDDEN);
        placeBestStar(frame, time, size);
      } else {
        pointAbove(frame, (2.3 + Math.abs(Math.sin(time * 3.6 + i * 0.4)) * 0.7) * size, position);
        const arrowScale = size * (isSelected ? 1.9 : 1.15);
        arrows.setMatrixAt(i, orientationMatrix(position, frame.up, frame.north, arrowScale, matrix));
      }
    });
    rings.instanceMatrix.needsUpdate = true;
    arrows.instanceMatrix.needsUpdate = true;
  }

  // 正面（南）を向いたまま、左右に首を振るように揺らす
  function placeBestStar(frame, time, size) {
    pointAbove(frame, (3.1 + Math.abs(Math.sin(time * 3.6)) * 0.8) * size, position);
    directionAt(frame, Math.PI - Math.sin(time * 2) * 0.6, facing);
    orientationMatrix(position, frame.up, facing, size * 1.5, bestStar.matrix);
  }

  return { setMarks, setPath, update };
}
