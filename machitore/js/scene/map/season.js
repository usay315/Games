// 季節：雪、紅葉、海の色、木の葉の色を、月に合わせて変える。南半球は季節が逆になる
import * as THREE from 'three';

const AUTUMN = 2;
const SPRING = 0;
// 春夏秋冬の海の色（深い所、明るい所）。日本の地図だけで変える
const SEA_COLORS = [
  ['#38a6ea', '#74d6f0'],
  ['#1f93ea', '#54d2f5'],
  ['#2f8fd6', '#62bfe2'],
  ['#2a7fc4', '#7cc3e2'],
];
const CHANGE_SPEED = 1.2; // 大きいほど、早く次の季節の色になる

// 0：春（3〜5月）、1：夏、2：秋、3：冬（北半球）
const seasonOfMonth = (month) => Math.floor(((month + 9) % 12) / 3);
function northernSnow(month) {
  if (month === 12 || month <= 2) return 1;
  return month === 3 ? 0.35 : 0;
}

export function createSeason({ sphere, seasonUniforms }, sea, trees) {
  const target = { snowNorth: 0, snowSouth: 0, autumnNorth: 0, autumnSouth: 0 };
  const targetDeepColor = new THREE.Color(SEA_COLORS[1][0]);
  const targetShallowColor = new THREE.Color(SEA_COLORS[1][1]);
  // amount は、目標へ近づける割合（0〜1）
  const approachTarget = (amount) => {
    const { uSnowNorth, uSnowSouth, uAutumnNorth, uAutumnSouth } = seasonUniforms;
    uSnowNorth.value += (target.snowNorth - uSnowNorth.value) * amount;
    uSnowSouth.value += (target.snowSouth - uSnowSouth.value) * amount;
    uAutumnNorth.value += (target.autumnNorth - uAutumnNorth.value) * amount;
    uAutumnSouth.value += (target.autumnSouth - uAutumnSouth.value) * amount;
    if (sphere) return;
    sea.deepColor.lerp(targetDeepColor, amount);
    sea.shallowColor.lerp(targetShallowColor, amount);
  };
  return {
    // month は1〜12。now なら、ゆっくり変えずにすぐ変える
    setMonth(month, now = false) {
      const season = seasonOfMonth(month);
      target.snowNorth = northernSnow(month);
      target.snowSouth = month >= 6 && month <= 8 ? 1 : 0;
      target.autumnNorth = season === AUTUMN ? 1 : 0;
      target.autumnSouth = season === SPRING && sphere ? 1 : 0;
      targetDeepColor.set(SEA_COLORS[season][0]);
      targetShallowColor.set(SEA_COLORS[season][1]);
      trees.setSeason(season, month);
      if (now) approachTarget(1);
    },
    update(dt) {
      approachTarget(1 - Math.exp(-dt * CHANGE_SPEED));
    },
  };
}
