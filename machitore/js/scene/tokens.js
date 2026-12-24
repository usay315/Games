// 駒。プレイヤーごとの乗りものと、それに乗るキャラ。
// マスに止まるときの場所と向きも、ここで決める。線路を進む動きは token-moves.js
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { CHARACTERS, PLAYER_COLORS } from '../characters.js';
import { SKINS } from '../save/medals.js';
import { loadCharacterModel } from './character-models.js';
import { buildVehicle } from './models/vehicles.js';
import { orientationMatrix } from './projection.js';

// キャラの身長に対する、乗っているときの大きさ
const RIDER_SCALE = 0.88;
// キャラの動きを切りかえるときに重ねる時間（秒）
const ACTION_FADE = 0.18;

// 止まっている駒の向き。カメラにキャラの顔が見えるように、手前から少し東へ向ける
export const parkedDirection = (frame, target) =>
  target.copy(frame.north).negate().addScaledVector(frame.east, 0.75).normalize();

/**
 * @typedef {object} Token
 * @property {number} playerIndex
 * @property {object} vehicle 乗りもの（models/vehicles.js の buildVehicle の返り値）
 * @property {THREE.Group} rider キャラを入れる場所
 * @property {THREE.Mesh} shadow 足もとの丸い影
 * @property {THREE.Vector3} pos 地面の上の位置
 * @property {THREE.Vector3} up
 * @property {THREE.Vector3} dir 前の向き
 * @property {number} h 地面からの高さ
 * @property {number} hop キャラが跳ねている高さ
 * @property {string} kind 乗りものの種類（rail・fast・ship・air）
 */

export async function createTokens(context) {
  const { state, board, scene, map, unit, animation, vehicleKindAt, altitudeAt } = context;
  const shadowTexture = createShadowTexture();
  const tokens = await Promise.all(state.players.map((player) => createToken(player, scene, shadowTexture)));

  // マスに止まる場所。同じマスに何人もいるときは、まわりに並べる
  function parkingSpot(playerIndex, node) {
    const { p, east, north } = map.nodeFrame[node];
    const spot = p.clone();
    const visitors = state.players.filter((player) => player.at === node).map((player) => player.i);
    const order = visitors.indexOf(playerIndex);
    if (visitors.length > 1 && order >= 0) {
      const radius = (board.nodes[node].kind === 'town' ? 1.55 : 1.15) * unit;
      const angle = (order / visitors.length) * Math.PI * 2 + Math.PI / 4;
      spot.addScaledVector(east, Math.cos(angle) * radius).addScaledVector(north, Math.sin(angle) * radius * 0.8);
    }
    return spot;
  }

  // 駒を、プレイヤーが今いるマスに止める。isInstant が true なら動きを付けない
  function rest(playerIndex, isInstant) {
    const token = tokens[playerIndex];
    const node = state.players[playerIndex].at;
    const frame = map.nodeFrame[node];
    const spot = parkingSpot(playerIndex, node);
    const direction = parkedDirection(frame, new THREE.Vector3());
    const altitude = altitudeAt(node);
    token.up.copy(frame.up);
    setVehicleKind(token, vehicleKindAt(node));
    if (isInstant) {
      token.pos.copy(spot);
      token.dir.copy(direction);
      token.h = altitude;
      return null;
    }
    const from = { pos: token.pos.clone(), dir: token.dir.clone(), h: token.h };
    return animation.tween(260, (t) => {
      token.pos.lerpVectors(from.pos, spot, t);
      token.dir.lerpVectors(from.dir, direction, t).normalize();
      token.h = from.h + (altitude - from.h) * t;
    });
  }

  // except のプレイヤーを除いて、全員を止まる場所に並べなおす
  function restAll(except = -1) {
    state.players.forEach((player) => {
      if (player.i !== except) rest(player.i);
    });
  }

  async function hop(playerIndex, count = 2) {
    const token = tokens[playerIndex];
    playAction(token, 'jump', true);
    for (let i = 0; i < count; i++) {
      await animation.tween(260, (t) => {
        token.hop = Math.sin(t * Math.PI) * 0.9;
      });
    }
    token.hop = 0;
    playAction(token, 'idle');
  }

  const position = new THREE.Vector3();
  function update(dt) {
    for (const token of tokens) {
      const { vehicle, rider, shadow, pos, up, dir } = token;
      token.mixer?.update(dt);
      position.copy(pos).addScaledVector(up, token.h);
      orientationMatrix(position, up, dir, unit, vehicle.group.matrix);
      rider.position.y = vehicle.seats[token.kind][1] + token.hop;
      if (token.kind === 'air') vehicle.prop.rotation.z += dt * 26;
      // 影は地面から少し浮かせて、線路やマスに埋もれないようにする。高く飛ぶほど薄くする
      position.copy(pos).addScaledVector(up, 0.36 * unit + 0.02);
      orientationMatrix(position, up, dir, unit, shadow.matrix);
      shadow.material.opacity = 0.8 / (1 + token.h * 0.3);
    }
  }

  return { tokens, rest, restAll, hop, update };
}

/** @returns {Promise<Token>} */
async function createToken(player, scene, shadowTexture) {
  const vehicle = buildVehicle(
    PLAYER_COLORS[player.i],
    SKINS.find((skin) => skin.id && skin.id === player.skin),
  );
  vehicle.group.matrixAutoUpdate = false;
  const rider = new THREE.Group();
  scene.add(vehicle.group);
  vehicle.group.add(rider);
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 4.4).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false }),
  );
  shadow.matrixAutoUpdate = false;
  shadow.renderOrder = 3;
  scene.add(shadow);

  const token = {
    playerIndex: player.i,
    vehicle,
    rider,
    shadow,
    pos: new THREE.Vector3(),
    up: new THREE.Vector3(0, 1, 0),
    dir: new THREE.Vector3(0, 0, 1),
    h: 0,
    hop: 0,
    kind: 'rail',
    // キャラの動き。モデルを読めなかったときは、mixer が null、actions が空のまま
    mixer: null,
    actions: {},
    currentAction: null,
  };
  const gltf = await loadCharacterModel(player.char);
  if (gltf) addCharacter(token, gltf, CHARACTERS[player.char].h || 1.75);
  playAction(token, 'idle');
  setVehicleKind(token, 'rail');
  return token;
}

// height はキャラの身長（m）
function addCharacter(token, gltf, height) {
  const model = cloneSkinned(gltf.scene);
  const { min, max } = new THREE.Box3().setFromObject(model);
  model.scale.multiplyScalar((height * RIDER_SCALE) / Math.max(0.1, max.y - min.y));
  token.rider.add(model);
  if (!gltf.animations.length) return;
  token.mixer = new THREE.AnimationMixer(model);
  for (const clip of gltf.animations) token.actions[clip.name] = token.mixer.clipAction(clip);
}

// キャラの動きを切りかえる。playsOnce が true なら1回で止める
export function playAction(token, name, playsOnce = false) {
  const action = token.actions[name];
  if (!action || token.currentAction === action) return;
  action.reset();
  if (playsOnce) {
    action.setLoop(THREE.LoopOnce);
    action.clampWhenFinished = true;
  }
  action.fadeIn(ACTION_FADE).play();
  token.currentAction?.fadeOut(ACTION_FADE);
  token.currentAction = action;
}

export function setVehicleKind(token, kind) {
  token.kind = kind;
  token.vehicle.set(kind);
  token.rider.position.set(...token.vehicle.seats[kind]);
}

function createShadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(32, 32, 4, 32, 32, 31);
  gradient.addColorStop(0, 'rgba(10,25,50,.5)');
  gradient.addColorStop(1, 'rgba(10,25,50,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}
