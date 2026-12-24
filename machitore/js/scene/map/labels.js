// まちの名札。全部のまちの名前を1枚の絵に並べて描き、1回の描画で済ませる
import * as THREE from 'three';
import { withoutKana } from '../../kana.js';
import { createCanvasTexture } from '../canvas-texture.js';
import { LABEL_FRAGMENT_SHADER, LABEL_VERTEX_SHADER, shaderDefines } from './shaders.js';

// 1枚分の大きさ（ピクセル）と、絵の横に並べる数
const CELL_WIDTH = 256;
const CELL_HEIGHT = 84;
const COLUMNS = 8;
const NAME_FONT = { weight: 900, size: 42, minSize: 18, step: 2 };
const KANA_FONT = { weight: 800, size: 19, minSize: 11, step: 1 };
const KANA_ONLY = /^[ァ-ヶー・ぁ-ん.A-Za-z]+$/; // ふりがなのいらない名前

export function createLabels({ board, sphere, scale, root, font }, nodeFrames) {
  const townNodes = board.nodes.filter((node) => node.kind === 'town');
  const rows = Math.ceil(townNodes.length / COLUMNS);
  const atlas = createCanvasTexture(CELL_WIDTH * COLUMNS, CELL_HEIGHT * rows, (context) => {
    townNodes.forEach((node, i) => {
      const x = (i % COLUMNS) * CELL_WIDTH;
      const y = Math.floor(i / COLUMNS) * CELL_HEIGHT;
      drawLabel(context, board.towns[node.town], x, y, font);
    });
  });
  atlas.anisotropy = 4;
  const geometry = labelGeometry(townNodes, nodeFrames, rows);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    defines: shaderDefines(sphere),
    uniforms: {
      uAtlas: { value: atlas },
      uMapScale: { value: scale },
      uCellSize: { value: new THREE.Vector2(1 / COLUMNS, 1 / rows) },
      uZoom: { value: 1 },
      uAspect: { value: CELL_WIDTH / CELL_HEIGHT },
    },
    vertexShader: LABEL_VERTEX_SHADER,
    fragmentShader: LABEL_FRAGMENT_SHADER,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false; // 位置をシェーダーで決めるので、画面の外かどうかを three.js が判定できない
  mesh.renderOrder = 20;
  root.add(mesh);

  const visibility = geometry.attributes.iVisible;
  return {
    mesh,
    setZoom(zoom) {
      material.uniforms.uZoom.value = zoom;
    },
    // 選べるまちの名札だけを出す。nodeIndexes が null なら全部出す
    focus(nodeIndexes) {
      const focused = nodeIndexes && new Set(nodeIndexes);
      townNodes.forEach((node, i) => {
        visibility.setX(i, !focused || focused.has(node.i) ? 1 : 0);
      });
      visibility.needsUpdate = true;
    },
  };
}

function labelGeometry(townNodes, nodeFrames, rows) {
  const plane = new THREE.PlaneGeometry(1, 1);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = plane.index;
  geometry.setAttribute('position', plane.attributes.position);
  geometry.setAttribute('uv', plane.attributes.uv);
  geometry.instanceCount = townNodes.length;
  const addAttribute = (name, itemSize, valuesOf) => {
    const values = new Float32Array(townNodes.flatMap(valuesOf));
    geometry.setAttribute(name, new THREE.InstancedBufferAttribute(values, itemSize));
  };
  addAttribute('iPosition', 3, (node) => nodeFrames[node.i].p.toArray());
  addAttribute('iUp', 3, (node) => nodeFrames[node.i].up.toArray());
  addAttribute('iUv', 2, (_, i) => [(i % COLUMNS) / COLUMNS, 1 - (Math.floor(i / COLUMNS) + 1) / rows]);
  addAttribute('iVisible', 1, () => 1);
  return geometry;
}

function drawLabel(context, town, x, y, font) {
  const name = withoutKana(town.name);
  const hasKana = !KANA_ONLY.test(name);
  const centerX = x + CELL_WIDTH / 2;
  context.textAlign = 'center';
  context.textBaseline = 'alphabetic';
  const nameSize = fitFont(context, name, CELL_WIDTH - 26, NAME_FONT, font);
  const width = Math.max(context.measureText(name).width, 40) + 24;
  context.fillStyle = 'rgba(20,33,58,.86)';
  context.beginPath();
  context.roundRect(x + (CELL_WIDTH - width) / 2, y + (hasKana ? 4 : 14), width, hasKana ? 76 : 60, 16);
  context.fill();
  context.fillStyle = '#fff';
  const baseline = y + 70 - (hasKana ? 2 : 12) - (NAME_FONT.size - nameSize) / 3; // 小さい字は少し上げて、中央にそろえる
  context.fillText(name, centerX, baseline);
  if (!hasKana) return;
  context.fillStyle = '#ffe27a';
  fitFont(context, town.kana, width - 8, KANA_FONT, font);
  context.fillText(town.kana, centerX, y + 25);
}
// 幅に収まるまで文字を小さくして、決まった大きさを返す
function fitFont(context, text, maxWidth, { weight, size, minSize, step }, font) {
  let fittedSize = size;
  context.font = `${weight} ${fittedSize}px ${font}`;
  while (context.measureText(text).width > maxWidth && fittedSize > minSize) {
    fittedSize -= step;
    context.font = `${weight} ${fittedSize}px ${font}`;
  }
  return fittedSize;
}
