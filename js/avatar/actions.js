// 動き（act）の中身。どのポーズを、何秒の所に置くか
//
// 動きは2種類ある。再生は js/avatar/action-player.js がする。
//   打つ動き（fore・back・serve・smash）
//     pre         ため。始めてからの [秒, ポーズ]
//     hold        ためたまま待つ長さ（秒）。過ぎたら、当たらなくても振りきる
//     post        前への振り。当たる瞬間を 0 とした [秒, ポーズ]
//     late        先読みがないとき、打ってから当たる姿勢になるまでの秒数。省くと CONFIG.anim.swingLate
//     jump        振りはじめに跳ぶ高さ（m）
//     racketPath  ラケットの芯が通る位置（RACKET_PATH の1つ）
//     racketKeys  その位置を通る時刻。post と同じ時計
//   ほかの動き
//     keys        始めてからの [秒, ポーズ]。最初から最後まで通す
//     loop        くり返す長さ（秒）
// どちらも、face があれば動きの間の表情になる。ポーズの null は、待つ・走るの姿勢に戻ることを表す
import { CONFIG } from '../config.js';
import {
  BACK,
  CHEER,
  DANCE,
  DIVE_FLY,
  DIVE_LAND,
  DIVE_PUSH,
  DIVE_PUSHUP,
  FORE,
  GETUP,
  RACKET_PATH,
  READY,
  SAD,
  SERVE,
  victoryPose,
} from './poses.js';
import { addY, mixPose } from './pose-math.js';

const ANIM = CONFIG.anim;

// フォアとバック。lane は打つ方向（-1 左、0 中央、1 右）、volley はボレーの小さな振り
function groundStroke(shape, path, lane, volley) {
  const size = (pose) => (volley ? mixPose(READY, pose, 0.5) : pose);
  const finish = addY(size(shape.ft), 'chest', -lane * 0.25);
  const over = { ...finish, chest: [finish.chest[0], finish.chest[1] * 1.22, finish.chest[2]] };
  return {
    pre: [
      [0, null],
      [volley ? 0.1 : 0.2, size(shape.tb)],
    ],
    hold: 0.5,
    // 振りきったあと、少し止めてから構えに戻す
    post: [
      [-ANIM.swingFwd, size(shape.tb)],
      [0, addY(shape.c, 'chest', -lane * 0.25)],
      [0.1, over],
      [0.21, finish],
      [0.45, finish],
      [0.67, null],
    ],
    // ボレーは小さく引く
    racketPath: volley ? { ...path, tb: path.tb.map((v, i) => path.c[i] + (v - path.c[i]) * 0.45) } : path,
    racketKeys: [
      [-ANIM.swingFwd, 'tb'],
      [0, 'c'],
      [0.1, 'over'],
      [0.21, 'ft'],
      [0.45, 'ft'],
    ],
  };
}

// サーブとスマッシュ。跳んで打つ。先読みがないときは、跳び上がりの頂点の近くで当たる姿勢になる
const overhead = ({ raise, hold, late, jump }) => ({
  pre: [
    [0, null],
    [raise, SERVE.trophy],
  ],
  hold,
  late,
  jump,
  post: [
    [-0.07, SERVE.trophy],
    [0, SERVE.c],
    [0.16, SERVE.ft],
    [0.44, SERVE.ft],
    [0.69, null],
  ],
  face: 'effort',
  racketPath: RACKET_PATH.serve,
  racketKeys: [
    [-0.07, 'tb'],
    [0, 'c'],
    [0.16, 'ft'],
    [0.44, 'ft'],
  ],
});

// 飛びこみ。side は向き（1 が右）、dur は動けるようになるまでの時間で、その瞬間に構えへ戻る。
// 最後の diveSettle 秒で、しゃがんだ姿勢から構えへ。その前の diveRise 秒で、寝た姿勢からしゃがむまで起き上がる
function dive(side, dur, hand) {
  const s = side * hand;
  const { push, fly, land } = ANIM.diveKeys;
  const ready = Math.max(0.6, dur);
  const crouch = Math.max(land + 0.12, ready - ANIM.diveSettle);
  const rise = Math.max(land + 0.04, crouch - ANIM.diveRise);
  return {
    keys: [
      [0, null],
      [push, DIVE_PUSH(s)],
      [fly, DIVE_FLY(s)],
      [land, DIVE_LAND(s)],
      [rise, DIVE_LAND(s)],
      [(rise + crouch) / 2, DIVE_PUSHUP(s)],
      [crouch, GETUP(s)],
      [Math.max(ready, crouch + 0.15), null],
    ],
    face: 'effort',
    side,
  };
}

// 動きの名前ごとに、中身を作る関数。p はキャラの情報、hand は利き手（右 1、左 -1）、o は act() に渡された設定。
// 左ききは骨の左右が逆なので、打つ方向と飛ぶ向きを反転する
export const ACTIONS = {
  fore: (p, hand, o) => groundStroke(FORE, RACKET_PATH.fore, (o.lane || 0) * hand, o.volley),
  back: (p, hand, o) => groundStroke(BACK, RACKET_PATH.back, (o.lane || 0) * hand, o.volley),
  serve: () => overhead({ raise: 0.5, hold: 1.2, late: 0.08, jump: ANIM.serveJump }),
  smash: () => overhead({ raise: 0.12, hold: 0.35, late: 0.06, jump: ANIM.smashJump }),
  dive: (p, hand, o) => dive(o.side || 1, o.dur ?? 0.9, hand),
  // ガッツポーズ
  cheer: () => ({
    keys: [
      [0, null],
      [0.15, CHEER[0]],
      [0.4, CHEER[1]],
      [0.6, CHEER[0]],
      [0.85, CHEER[1]],
      [1.3, null],
    ],
    face: 'happy',
  }),
  sad: () => ({
    keys: [
      [0, null],
      [0.3, SAD],
      [1.0, SAD],
      [1.4, null],
    ],
    face: 'sad',
  }),
  // 決めポーズ
  pose: (p) => {
    const [windup, finish] = victoryPose(p);
    return {
      keys: [
        [0, null],
        [0.18, windup],
        [0.35, finish],
        [1.3, finish],
        [1.6, null],
      ],
      face: 'happy',
    };
  },
  // 勝利のダンス。止めるまでくり返す
  dance: () => ({
    keys: [
      [0, DANCE[0]],
      [0.4, DANCE[1]],
      [0.8, DANCE[2]],
      [1.2, DANCE[3]],
      [1.6, DANCE[0]],
    ],
    face: 'happy',
    loop: 1.6,
  }),
  // 相手が打った瞬間の小さな跳ね
  split: () => ({
    keys: [
      [0, null],
      [0.1, { hipY: 0.05 }],
      [
        0.22,
        {
          hipY: -0.1,
          rUL: [0.45, 0, 0.18],
          lUL: [0.45, 0, -0.18],
          rLL: [-0.9, 0, 0],
          lLL: [-0.9, 0, 0],
          rF: [0.45, 0, 0],
          lF: [0.45, 0, 0],
        },
      ],
      [0.35, null],
    ],
  }),
};
