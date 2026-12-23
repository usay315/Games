// プレイヤーの駒の乗りもの：汽車・速い列車・船・飛行機と、にじいろ列車の虹。前は +z
import * as THREE from 'three';
import { CREAM, GOLD, NAVY, WHITE } from '../palette.js';
import { box, cylinder, mergeParts, part, roundedBox, sphere } from '../shapes.js';

const WINDOW = '#9fe0ff';
const LAMP = '#fff7c2';
const CORAL = '#ff6b5e';
const QUARTER_TURN = Math.PI / 2;

// キャラが座る位置
const SEATS = { rail: [0, 0.48, -0.72], fast: [0, 0.6, -0.72], ship: [0, 0.52, -0.5], air: [0, 1.0, -0.35] };

/**
 * 4つの乗りものを重ねて作り、set() で1つだけ見せる。
 * @param {string} playerColor プレイヤーの色。着せかえをしても、客車の壁・煙突・翼などに残して、だれの駒か分かるようにする
 * @param {{ body?: string, lite?: string, dark?: string } | null} skin 着せかえの色。なければ全体がプレイヤーの色になる
 */
export function buildVehicle(playerColor, skin = null) {
  const colors = vehicleColors(playerColor, skin);
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  const mesh = (parts) => {
    const result = new THREE.Mesh(mergeParts(parts), material);
    result.castShadow = true;
    return result;
  };
  const propeller = mesh(propellerParts());
  propeller.position.set(0, 0.56, 1.52);
  const vehicles = {
    rail: new THREE.Group().add(mesh(locomotiveParts(colors)), mesh(passengerCarParts(colors))),
    fast: new THREE.Group().add(mesh(fastTrainParts(colors))),
    ship: new THREE.Group().add(mesh(shipParts(colors))),
    air: new THREE.Group().add(mesh(airplaneParts(colors)), propeller),
  };
  const group = new THREE.Group().add(...Object.values(vehicles));
  const set = (kind) => {
    for (const [name, vehicle] of Object.entries(vehicles)) vehicle.visible = name === kind;
  };
  set('rail');
  return { group, prop: propeller, seats: SEATS, set };
}

function vehicleColors(playerColor, skin) {
  const player = new THREE.Color(playerColor);
  const body = skin?.body ? new THREE.Color(skin.body) : player;
  const dark = skin?.dark ? new THREE.Color(skin.dark) : body.clone().multiplyScalar(0.62);
  const light = skin?.lite ? new THREE.Color(skin.lite) : body.clone().lerp(new THREE.Color(WHITE), 0.45);
  return { player, body, dark, light, wing: skin?.body ? player : light };
}

const WHEEL_X = 0.52;
const WHEEL_RADIUS = 0.2;
const wheels = (zs) =>
  zs.flatMap((z) =>
    [-WHEEL_X, WHEEL_X].map((x) =>
      part(cylinder(WHEEL_RADIUS, WHEEL_RADIUS, 0.12, 12), NAVY, x, WHEEL_RADIUS, z, { rz: QUARTER_TURN }),
    ),
  );

const locomotiveParts = ({ body, dark, light }) => [
  part(roundedBox(1.0, 0.22, 1.7, 0.08), dark, 0, 0.36, 0.95),
  part(cylinder(0.38, 0.38, 1.05, 14), body, 0, 0.82, 1.2, { rx: QUARTER_TURN }),
  part(roundedBox(0.94, 0.86, 0.6, 0.1), body, 0, 0.92, 0.42),
  part(roundedBox(1.08, 0.12, 0.74, 0.05), light, 0, 1.4, 0.42),
  part(cylinder(0.17, 0.12, 0.4, 10), dark, 0, 1.32, 1.44),
  part(cylinder(0.21, 0.21, 0.08, 10), light, 0, 1.52, 1.44),
  part(sphere(0.12, 8, 6), GOLD, 0, 1.24, 1.04),
  part(cylinder(0.16, 0.16, 0.08, 12), LAMP, 0, 0.86, 1.76, { rx: QUARTER_TURN }),
  part(box(0.9, 0.16, 0.14), GOLD, 0, 0.34, 1.84),
  part(box(0.3, 0.3, 0.64), WINDOW, 0.34, 1.05, 0.42),
  part(box(0.3, 0.3, 0.64), WINDOW, -0.34, 1.05, 0.42),
  ...wheels([0.42, 0.95, 1.48]),
];

// 屋根がなく、キャラが乗る車
const passengerCarParts = ({ player, dark }) => [
  part(roundedBox(1.06, 0.2, 1.3, 0.08), dark, 0, 0.36, -0.72),
  part(roundedBox(1.08, 0.42, 0.12, 0.05), player, 0, 0.6, -0.12),
  part(roundedBox(1.08, 0.42, 0.12, 0.05), player, 0, 0.6, -1.32),
  part(roundedBox(0.12, 0.42, 1.3, 0.05), player, 0.5, 0.6, -0.72),
  part(roundedBox(0.12, 0.42, 1.3, 0.05), player, -0.5, 0.6, -0.72),
  part(box(0.86, 0.02, 1.08), CREAM, 0, 0.47, -0.72),
  ...wheels([-1.1, -0.36]),
];

// さいころを3個以上振ったときの、鼻の長い列車
const fastTrainParts = ({ player, body, dark, light }) => [
  part(sphere(0.5, 16, 10), body, 0, 0.56, 0.82, { s: [1.06, 0.84, 2.5] }),
  part(roundedBox(1.08, 0.56, 1.9, 0.16), body, 0, 0.56, -0.55),
  part(roundedBox(1.1, 0.13, 2.0, 0.05), light, 0, 0.5, -0.5),
  part(roundedBox(0.86, 0.04, 1.2, 0.02), CREAM, 0, 0.85, -0.72),
  part(sphere(0.4, 12, 8), WINDOW, 0, 0.82, 0.5, { s: [0.92, 0.62, 1.15] }),
  part(roundedBox(0.96, 0.2, 2.7, 0.06), dark, 0, 0.22, -0.05),
  part(sphere(0.09, 8, 6), LAMP, 0.27, 0.5, 1.83),
  part(sphere(0.09, 8, 6), LAMP, -0.27, 0.5, 1.83),
  part(roundedBox(0.09, 0.42, 0.5, 0.04), player, 0.48, 0.98, -1.2),
  part(roundedBox(0.09, 0.42, 0.5, 0.04), player, -0.48, 0.98, -1.2),
];

const shipParts = ({ body, dark, wing }) => [
  part(hullGeometry(), body, 0, 0.26, 0),
  part(roundedBox(1.1, 0.06, 2.1, 0.03), CREAM, 0, 0.5, -0.12),
  part(roundedBox(0.7, 0.46, 0.6, 0.1), WHITE, 0, 0.78, 0.42),
  part(box(0.72, 0.16, 0.62), WINDOW, 0, 0.86, 0.42),
  part(cylinder(0.16, 0.18, 0.5, 10), wing, 0, 1.2, 0.36),
  part(cylinder(0.17, 0.17, 0.12, 10), dark, 0, 1.42, 0.36),
  part(new THREE.TorusGeometry(0.16, 0.05, 6, 12), CORAL, 0.6, 0.42, 0.1, { ry: QUARTER_TURN }),
];
// 船体：前をとがらせ、下を細くする
function hullGeometry() {
  const geometry = roundedBox(1.25, 0.5, 2.7, 0.22, 3);
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    const z = position.getZ(i);
    if (z > 0.3) position.setX(i, position.getX(i) * (1 - (z - 0.3) * 0.62));
    if (y < 0) position.setX(i, position.getX(i) * 0.72);
  }
  return geometry;
}

const airplaneParts = ({ body, dark, wing }) => [
  part(sphere(0.52, 14, 10), body, 0, 0.55, 0.1, { s: [1, 0.92, 2.7] }),
  part(roundedBox(3.5, 0.1, 0.72, 0.05), wing, 0, 0.5, 0.3),
  part(roundedBox(1.4, 0.08, 0.4, 0.04), wing, 0, 0.72, -1.12),
  part(roundedBox(0.09, 0.62, 0.46, 0.04), body, 0, 1.02, -1.14),
  part(roundedBox(0.72, 0.1, 0.9, 0.05), CREAM, 0, 0.98, -0.35),
  part(cylinder(0.16, 0.16, 0.7, 8), dark, 0.62, 0.12, 0.3, { rx: QUARTER_TURN }),
  part(cylinder(0.16, 0.16, 0.7, 8), dark, -0.62, 0.12, 0.3, { rx: QUARTER_TURN }),
];
const propellerParts = () => [
  part(roundedBox(0.12, 1.3, 0.06, 0.03), '#ffe27a'),
  part(sphere(0.11, 8, 6), WHITE, 0, 0, 0.05),
];

// ---------- にじいろ列車 ----------
const RAINBOW_COLORS = ['#ff4d5a', '#ff9a2e', '#ffe14d', '#4fd06a', '#38b6ff', '#5a6bff', '#b06bff'];
// 駒の上にかける7色の弧
export const rainbowTrainGeometry = () =>
  mergeParts(
    RAINBOW_COLORS.map((color, i) =>
      part(new THREE.TorusGeometry(2.05 - i * 0.15, 0.09, 5, 22, Math.PI), color, 0, 0.1, 0),
    ),
  );
