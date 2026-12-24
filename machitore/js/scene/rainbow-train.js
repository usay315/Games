// にじいろ列車。1台だけで、いないときは隠しておく
import * as THREE from 'three';
import { pointBetween } from '../rules/geo.js';
import { easeOutBack, linear } from './animation.js';
import { buildVehicle, rainbowTrainGeometry } from './models/vehicles.js';
import { orientationMatrix } from './projection.js';
import { parkedDirection } from './tokens.js';

const BODY_COLORS = { body: '#ff5d73', lite: '#ffe14d', dark: '#3b7bff' };

export function createRainbowTrain(context) {
  const { state, board, scene, map, projection, isGlobe, unit, animation, vehicleKindAt, altitudeAt } = context;
  const vehicle = buildVehicle(BODY_COLORS.body, BODY_COLORS);
  // 頭の上の、7色の輪
  const arch = new THREE.Mesh(rainbowTrainGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true }));
  arch.position.set(0, 0.5, 0);
  vehicle.group.add(arch);
  vehicle.group.visible = false;
  vehicle.group.matrixAutoUpdate = false;
  scene.add(vehicle.group);

  const pos = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const dir = new THREE.Vector3(0, 0, 1);
  let altitude = 0;
  // 出てくるときと消えるときの大きさの割合
  let size = 1;
  let node = -1;

  // 今の対戦の状態に合わせる
  function sync() {
    vehicle.group.visible = Boolean(state.rb);
    if (!state.rb) return;
    node = state.rb.at;
    const frame = map.nodeFrame[node];
    vehicle.set(vehicleKindAt(node));
    pos.copy(frame.p);
    up.copy(frame.up);
    parkedDirection(frame, dir);
    altitude = altitudeAt(node);
    size = 1;
  }

  function appear() {
    sync();
    return animation.tween(
      620,
      (t) => {
        size = easeOutBack(t);
      },
      linear,
    );
  }

  // 空へ上がりながら消える
  async function leave() {
    if (!vehicle.group.visible) return;
    await animation.tween(700, (t) => {
      size = 1 - t;
      altitude += t * 0.5 * unit;
    });
    vehicle.group.visible = false;
  }

  async function moveAlong(from, path) {
    let previous = from;
    for (const next of path) {
      await moveToNextNode(previous, next);
      node = next;
      previous = next;
    }
  }

  function moveToNextNode(previous, next) {
    const start = board.nodes[previous];
    const end = board.nodes[next];
    const startGround = map.nodeH(start);
    const endGround = map.nodeH(end);
    const startAltitude = altitudeAt(previous);
    const endAltitude = altitudeAt(next);
    const direction = map.nodeFrame[next].p.clone().sub(map.nodeFrame[previous].p);
    const hasDirection = direction.lengthSq() > 1e-6;
    direction.normalize();
    vehicle.set(vehicleKindAt(next));
    return animation.tween(
      300,
      (t) => {
        const point = pointBetween(start, end, t, isGlobe);
        const frame = projection.frame(point.lon, point.lat, startGround + (endGround - startGround) * t);
        pos.copy(frame.p);
        up.copy(frame.up);
        if (hasDirection) dir.lerp(direction, 0.3).normalize();
        altitude = startAltitude + (endAltitude - startAltitude) * t;
      },
      linear,
    );
  }

  const position = new THREE.Vector3();
  function update(time) {
    if (!vehicle.group.visible) return;
    const hover = (0.15 + Math.abs(Math.sin(time * 3)) * 0.25) * unit;
    position.copy(pos).addScaledVector(up, altitude + hover);
    orientationMatrix(position, up, dir, unit * 1.15 * Math.max(0.001, size), vehicle.group.matrix);
  }

  return {
    sync,
    // 出来事 rainbow を見せる。act は come（現れる）、move（進む）、catch（追いつかれる）、bye（帰る）
    play(act, event) {
      if (act === 'come') return appear();
      if (act === 'bye' || act === 'catch') return leave();
      return moveAlong(event.from, event.path);
    },
    // 今いるマス。いないときは -1
    currentNode: () => (vehicle.group.visible ? node : -1),
    update,
  };
}
