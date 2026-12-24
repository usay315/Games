// 駒が線路に沿って進む動きと、空を飛んで遠くのまちへ移る動き。どちらもカメラが駒を追う
import * as THREE from 'three';
import { pointBetween } from '../rules/board.js';
import { easeOut, linear } from './animation.js';
import { playAction, setVehicleKind } from './tokens.js';

const { clamp } = THREE.MathUtils;

// 進み具合がこれをこえたら、着く直前なので、少し先の点から向きを求めない
const NEAR_END = 0.96;

export function createTokenMoves(context, { tokens, moneyBags, cameraControl }) {
  const { state, board, map, projection, isGlobe, unit, animation, altitudeAt } = context;
  const ahead = new THREE.Vector3();
  const here = new THREE.Vector3();

  // from から to への向き。長さはそろえていない
  const chord = (from, to) => projection.pos(to.lon, to.lat, 0, ahead).sub(projection.pos(from.lon, from.lat, 0, here));

  // path のマスを順に進む。from は今いるマス、step は1マスにかける時間（ミリ秒）、
  // fast は速い列車に乗るか。マスに着くたびに onStep(マスの番号, 何番目か) を呼ぶ
  async function travel(playerIndex, from, path, { step = 210, onStep, fast } = {}) {
    const token = tokens[playerIndex];
    playAction(token, 'idle');
    let previous = from;
    for (const [i, next] of path.entries()) {
      // 同じマスに何人もいると、マスの中心からずれて止まっている。最初の1マスで、そのずれをなくす
      const offset = i === 0 ? token.pos.clone().sub(map.nodeFrame[previous].p) : null;
      const isLast = i === path.length - 1;
      await moveToNextNode(token, previous, next, { offset, fast, step, easing: isLast ? easeOut(1.6) : linear });
      if (state.drops[next] === undefined && moneyBags.has(next)) moneyBags.sync();
      onStep?.(next, i);
      previous = next;
    }
  }

  function moveToNextNode(token, previous, next, { offset, fast, step, easing }) {
    const start = board.nodes[previous];
    const end = board.nodes[next];
    const link = start.to.find((candidate) => candidate.n === next);
    const type = link ? board.edges[link.e].type : 'air';
    setVehicleKind(token, fast && type === 'rail' ? 'fast' : type);
    const startAltitude = altitudeAt(previous);
    const endAltitude = altitudeAt(next);
    const startGround = map.nodeH(start);
    const endGround = map.nodeH(end);
    const startDirection = token.dir.clone();

    return animation.tween(
      step,
      (t) => {
        const point = pointBetween(start, end, t, isGlobe);
        const frame = projection.frame(point.lon, point.lat, startGround + (endGround - startGround) * t);
        token.pos.copy(frame.p);
        if (offset) token.pos.addScaledVector(offset, 1 - t);
        token.up.copy(frame.up);
        const direction =
          t < NEAR_END ? chord(point, pointBetween(start, end, Math.min(1, t + 0.04), isGlobe)) : chord(start, end);
        if (direction.lengthSq() > 1e-9) {
          token.dir
            .copy(startDirection)
            .lerp(direction.normalize(), Math.min(1, t * 3))
            .normalize();
        }
        // 飛行機はゆるく上がって下り、ほかは小さく1回はずむ
        const bump = type === 'air' ? Math.sin(Math.PI * t) * 0.3 : Math.abs(Math.sin(t * Math.PI)) * 0.12;
        token.h = startAltitude + (endAltitude - startAltitude) * t + bump * unit;
        cameraControl.follow(frame.p, 5.5);
      },
      easing,
    );
  }

  // マスを通らずに、from から to のマスへ飛ぶ。遠いほど高く飛ぶ
  async function fly(playerIndex, from, to) {
    const token = tokens[playerIndex];
    const start = board.nodes[from];
    const end = board.nodes[to];
    setVehicleKind(token, 'air');
    const startAltitude = token.h;
    const peak = clamp(map.nodeFrame[from].p.distanceTo(map.nodeFrame[to].p) * 0.22, 3, 16) * unit;
    await animation.tween(1300, (t) => {
      const point = pointBetween(start, end, t, isGlobe);
      const frame = projection.frame(point.lon, point.lat, map.TOP);
      token.pos.copy(frame.p);
      token.up.copy(frame.up);
      if (t < NEAR_END) {
        token.dir.copy(chord(point, pointBetween(start, end, t + 0.03, isGlobe))).normalize();
      }
      token.h = startAltitude * (1 - t) + Math.sin(Math.PI * t) * peak;
      cameraControl.follow(frame.p, 6);
    });
  }

  return { travel, fly };
}
