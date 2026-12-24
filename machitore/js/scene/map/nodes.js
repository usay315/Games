// マス：種類ごとの色の円盤と、まちの広場
import * as THREE from 'three';
import { createCanvasTexture } from '../canvas-texture.js';
import { orientationMatrix } from '../projection.js';

const FULL_CIRCLE = Math.PI * 2;
const ICON_SIZE = 128;
// letter がない種類の印は、図形で描く
const DISC_KINDS = {
  plus: { color: '#36b7ff' },
  minus: { color: '#ff6b6b' },
  capsule: { color: '#ffb52e' },
  quiz: { color: '#9b6bff', letter: '？' },
  happen: { color: '#2ec98f', letter: '！' },
  onsen: { color: '#ff7f50', letter: 'ゆ' },
  airport: { color: '#2f5fd0', letter: '空' },
};
// 道の長さが near（短い道）のほかは、マスの間がせまいので、小さくして重なりを防ぐ
const DISC_RADIUS = { normal: 0.8, near: 0.92 };
const TOWN_COLOR = '#ff7a3d';

export function createNodes(context, nodeFrames) {
  const { board, scale } = context;
  const discRadius = (board.far === 'near' ? DISC_RADIUS.near : DISC_RADIUS.normal) * scale;
  const matrix = new THREE.Matrix4();
  // マスの番号 → { side, top, slot }。slot は InstancedMesh の中の番号
  const discs = new Map();

  // size は0〜1。0 なら見えない
  const putDisc = (node, size) => {
    const { side, top, slot } = discs.get(node.i);
    if (size) nodeMatrix(nodeFrames[node.i], discRadius * size, matrix);
    else matrix.makeScale(0, 0, 0);
    for (const mesh of [side, top]) {
      mesh.setMatrixAt(slot, matrix);
      mesh.instanceMatrix.needsUpdate = true;
    }
  };
  const isOpen = (node) => node.plan == null || board.plans[node.plan].open;

  const sideGeometry = new THREE.CylinderGeometry(1, 1.12, 0.34, 20, 1, true).translate(0, 0.17, 0);
  const topGeometry = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2).translate(0, 0.345, 0);
  for (const kind of Object.keys(DISC_KINDS)) {
    const nodes = board.nodes.filter((node) => node.kind === kind);
    if (!nodes.length) continue;
    const sideColor = new THREE.Color(DISC_KINDS[kind].color).multiplyScalar(0.82);
    const { side, top } = addDiscMeshes(context, nodes.length, {
      sideGeometry,
      topGeometry,
      sideColor,
      texture: discTexture(kind, context.font),
    });
    nodes.forEach((node, slot) => {
      discs.set(node.i, { side, top, slot });
      putDisc(node, isOpen(node) ? 1 : 0);
    });
  }
  addPlazas(context, nodeFrames);

  return {
    putDisc,
    // あとで開通する線路の途中のマス
    planNodes: (planIndex) => board.plans[planIndex].path.slice(1, -1).map((nodeIndex) => board.nodes[nodeIndex]),
  };
}

// 円盤の模様の上が北を向くようにする
const nodeMatrix = (frame, size, matrix) =>
  orientationMatrix(frame.p, frame.up, frame.north.clone().negate(), size, matrix);

function addDiscMeshes({ root }, count, { sideGeometry, topGeometry, sideColor, texture }) {
  const side = new THREE.InstancedMesh(sideGeometry, new THREE.MeshLambertMaterial({ color: sideColor }), count);
  const top = new THREE.InstancedMesh(topGeometry, new THREE.MeshBasicMaterial({ map: texture }), count);
  side.receiveShadow = true;
  root.add(side, top);
  return { side, top };
}

// まちのマス：白い台と、オレンジの輪
function addPlazas(context, nodeFrames) {
  const towns = context.board.nodes.filter((node) => node.kind === 'town');
  const matrix = new THREE.Matrix4();
  const { side, top } = addDiscMeshes(context, towns.length, {
    sideGeometry: new THREE.CylinderGeometry(1.35, 1.5, 0.3, 24, 1, true).translate(0, 0.15, 0),
    topGeometry: new THREE.CircleGeometry(1.35, 24).rotateX(-Math.PI / 2).translate(0, 0.305, 0),
    sideColor: 0xffffff,
    texture: plazaTexture(),
  });
  towns.forEach((node, i) => {
    nodeMatrix(nodeFrames[node.i], context.scale, matrix);
    side.setMatrixAt(i, matrix);
    top.setMatrixAt(i, matrix);
  });
}

// ---------- 模様 ----------
function fillCircle(context, radius, color) {
  context.fillStyle = color;
  context.beginPath();
  context.arc(ICON_SIZE / 2, ICON_SIZE / 2, radius, 0, FULL_CIRCLE);
  context.fill();
}
const discTexture = (kind, font) =>
  createCanvasTexture(ICON_SIZE, ICON_SIZE, (context) => {
    const { color, letter } = DISC_KINDS[kind];
    fillCircle(context, 64, '#fff');
    fillCircle(context, 54, color);
    context.fillStyle = '#fff';
    if (letter) {
      context.font = `900 86px ${font}`;
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText(letter, 64, 70);
    } else if (kind === 'capsule') {
      drawCapsule(context);
    } else {
      context.beginPath();
      context.roundRect(28, 54, 72, 20, 8);
      if (kind === 'plus') context.roundRect(54, 28, 20, 72, 8);
      context.fill();
    }
  });
// 上半分を塗った輪
function drawCapsule(context) {
  context.strokeStyle = '#fff';
  context.lineWidth = 9;
  context.beginPath();
  context.arc(64, 64, 30, Math.PI, 0);
  context.fill();
  context.beginPath();
  context.arc(64, 64, 30, 0, FULL_CIRCLE);
  context.stroke();
}
const plazaTexture = () =>
  createCanvasTexture(ICON_SIZE, ICON_SIZE, (context) => {
    fillCircle(context, 63, '#fff');
    fillCircle(context, 50, TOWN_COLOR);
    fillCircle(context, 34, '#fff');
  });
