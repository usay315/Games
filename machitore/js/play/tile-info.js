// マスの種類ごとの絵文字と説明
import { SPOT_INFO } from '../rules/spots.js';

// 行き先を選ぶときに出す [絵文字, 名前]
const TILE_INFO = {
  plus: ['🔵', '青の マス（お金が もらえる）'],
  minus: ['🔴', '赤の マス（お金が 出ていく）'],
  capsule: ['💊', 'カプセルの マス'],
  quiz: ['❓', 'クイズの マス'],
  happen: ['⚡', 'ハプニングの マス'],
  ...SPOT_INFO,
};

// 初めて止まったときの説明
const TILE_GUIDE = {
  onsen: '<b>{温泉|おんせん}の マス</b>：つかれが とれて、つぎの さいころが 1こ ふえるよ',
  airport:
    '<b>{空港|くうこう}の マス</b>：お金を はらうと、ほかの {空港|くうこう}の まちへ とべるよ。とばなくても いい',
  plus: '<b>青の マス</b>：お金が もらえる！ 夏は とくに たくさん もらえるよ',
  minus: '<b>赤の マス</b>：お金が 出ていく…。冬は とくに 大きいよ',
  capsule: '<b>カプセルの マス</b>：べんりな カプセルが もらえる',
  quiz: '<b>クイズの マス</b>：せいかいすると お金が もらえる',
  happen: '<b>ハプニングの マス</b>：何が {起|お}きるかな？',
};

export function tileInfo(kind) {
  const [icon, name] = TILE_INFO[kind];
  return { icon, name, guide: TILE_GUIDE[kind] };
}
