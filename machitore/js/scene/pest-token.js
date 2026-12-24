// カラッポンの3D。とりついたプレイヤーの駒の横に浮かぶ
import * as THREE from 'three';
import { buildPest } from './models/pest.js';
import { orientationMatrix } from './projection.js';

// 駒の右にどれだけ離すか。体が大きいほど離し、駒が隠れないようにする
const SIDE_DISTANCE = { chibi: 1.7, normal: 2.3, giga: 3 };

export function createPestToken({ game, state, scene, camera, unit, animation }, tokens) {
  const pest = buildPest();
  scene.add(pest.group);
  pest.group.visible = false;

  const pos = new THREE.Vector3();
  // とりついたプレイヤー。いないときは -1
  let hostIndex = -1;
  let hasAppeared = false;
  // 別の駒へ飛びうつる途中の位置。飛んでいないあいだは使わない
  const jumpPos = new THREE.Vector3();
  let isJumping = false;

  const spot = new THREE.Vector3();
  const sideways = new THREE.Vector3();
  function spotBeside({ pos: base, up, dir, h, kind }, target) {
    const { form } = pest.st;
    const height = h + (kind === 'air' ? 1.2 : 0.25) * unit + (form === 'giga' ? 0.9 * unit : 0);
    return target
      .copy(base)
      .addScaledVector(up, height)
      .addScaledVector(dir, -1.5 * unit)
      .addScaledVector(sideways.crossVectors(up, dir), -SIDE_DISTANCE[form] * unit);
  }

  // とりついたプレイヤーと、姿、眠っているかを合わせる
  function sync(playerIndex = state.pest.on) {
    hostIndex = playerIndex;
    pest.group.visible = hostIndex >= 0;
    if (hostIndex < 0) return;
    // はじめて現れるときは、大きさを少しずつ変えずに、すぐその姿にする
    pest.form(game.pestForm(), !hasAppeared);
    hasAppeared = true;
    pest.st.sleep = state.pest.sleep > 0;
  }

  // playerIndex の駒へ飛びうつる。どこにもいなかったときは、空から降りてくる
  async function jumpTo(playerIndex) {
    const token = tokens[playerIndex];
    const isFirst = !pest.group.visible;
    const from = pos.clone();
    sync(playerIndex);
    if (isFirst) from.copy(token.pos).addScaledVector(token.up, 22 * unit);
    await animation.tween(520, (t) => {
      const arc = isFirst ? 0 : Math.sin(t * Math.PI) * 3 * unit;
      jumpPos.copy(from).lerp(spotBeside(token, spot), t).addScaledVector(token.up, arc);
      isJumping = true;
    });
    isJumping = false;
    pest.bite();
  }

  const toCamera = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  function update(dt) {
    if (!pest.group.visible) return;
    const token = tokens[hostIndex];
    if (isJumping) pos.copy(jumpPos);
    else pos.lerp(spotBeside(token, spot), Math.min(1, dt * 9));
    pest.update(dt, unit * 0.92);
    toCamera.copy(camera.position).sub(pos);
    orientationMatrix(pos, token.up, toCamera, 1, matrix);
    pest.group.position.copy(pos);
    pest.group.quaternion.setFromRotationMatrix(matrix);
  }

  return { pest, sync, jumpTo, update };
}
