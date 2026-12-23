// 球を打てる範囲。打つ判定（player-shot.js、cpu-shot.js）と、
// 輪や振りを合わせるための先読み（just-timing.js、swing-timing.js）で同じ条件を使う
import { CONFIG } from '../config.js';
import { me, cpu } from './actors.js';

const PLAYER = CONFIG.player;
const SHOT = CONFIG.shot;
const CPU = CONFIG.cpu;

// 自分が飛びこまずに届く距離（m）。体と球の水平距離で比べる
export const playerReach = () => PLAYER.reach * me.mod.reach * CONFIG.physics.reachK;
// 自分が打てる位置と高さに球 p があるか。距離は含まない
export const inPlayerZone = (p) => p.z > 0.2 && p.y < SHOT.reachHigh;

// CPU が引きつけて打つ距離（m）
export const cpuSweet = () => CPU.sweet * cpu.mod.reach * CONFIG.physics.reachK;
// CPU が届くいちばん高い打点（m）
export const CPU_REACH_HIGH = SHOT.reachHigh - 0.4;
// CPU がネットに出ているか
export const cpuAtNet = () => cpu.pos.z > -CPU.volleyZ;
// CPU がボレーできるか。p は球の位置、bounces は打たれてからはねた回数
export const cpuCanVolley = (p, bounces) => bounces === 0 && cpuAtNet() && p.z < -0.5;
