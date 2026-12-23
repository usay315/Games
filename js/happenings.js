// ハプニングの一覧と、ハプニングごとの物理の変化。試合の決まりを一時的に変える遊び
//
// 起きるのは、サバイバルのルーレットで当たったときと、フリー対戦で「おまつりルール」を ON にしたときだけ。
// 進行と画面の帯は js/game/happening.js、風は js/weather.js、数字は CONFIG.happen。
// CPU も同じ物理でボールの動きを予測するので、ハプニング中もふつうに打ち返してくる。
import { CONFIG } from './config.js';

// name は帯と点数板の下に出す名前、icon は js/icons.js のキー。
// say は始まるときのロボマルの一言で、{ロボ}・{ロボね} は話す人の語尾に置きかわる（js/navi.js）。
// space は、うちゅうコートでも起きるか。もとから重力が弱く風もないコートなので、ふわふわ重力とかぜグルグルは起こさない。
export const HAPPENINGS = {
  big: {
    name: 'でかボール',
    icon: 'hapBig',
    space: true,
    say: 'ボールが でっかく なった{ロボ}！ ゆっくり 来るから よく 見て 打とう{ロボね}！',
  },
  float: {
    name: 'ふわふわ重力',
    icon: 'hapFloat',
    space: false,
    say: 'ふわふわ 重力だ{ロボ}！ ボールが 高く ゆっくり とぶ{ロボ}！',
  },
  gold: {
    name: 'ゴールデンタイム',
    icon: 'hapGold',
    space: true,
    say: 'ジャスト 1回で ★が まんタンだ{ロボ}！ ひっさつ がっせんだ{ロボ}！',
  },
  spin: {
    name: 'かぜグルグル',
    icon: 'hapSpin',
    space: false,
    say: '1点 ごとに 風が ぐるっと まわる{ロボ}！ 右上の やじるしを 見よう{ロボね}！',
  },
  hop: {
    name: 'ぽよんぽよん',
    icon: 'hapHop',
    space: true,
    say: 'ボールが ぽよんと 高く はねる{ロボ}！ 下がって まとう{ロボね}！',
  },
};
const HAP_KEYS = Object.keys(HAPPENINGS);

// そのコートで起きるハプニングの一覧。not は直前のハプニングで、続けて同じものにならないように除く
export function happenList(court, not = null) {
  const space = court === 'space';
  const ks = HAP_KEYS.filter((k) => (!space || HAPPENINGS[k].space) && k !== not);
  return ks.length ? ks : HAP_KEYS.filter((k) => !space || HAPPENINGS[k].space);
}
export function happenFor(court, not = null, rnd = Math.random) {
  const ks = happenList(court, not);
  return ks[Math.floor(rnd() * ks.length) % ks.length];
}

// ハプニング中の物理の変化。js/stages.js の setMods に渡す。書いていない項目はふだんのまま。
//   floaty         重力、球が届くまでの時間、ジャンプの高さを、うちゅうコートと同じにする（CONFIG.space）
//   radius         ボールの大きさの倍率。見た目だけでなく、地面やネットとの当たり判定にも効く
//   time, gravity  球が届くまでの時間と、重力の倍率。うちゅうコートでは使わず、CONFIG.space の数字のままにする
//   drag           空気抵抗の倍率
//   reach          ラケットが届く距離の倍率
//   hop            弾む高さの倍率
export function hapPhys(key, H = CONFIG.happen) {
  if (key === 'float') return { floaty: true };
  if (key === 'big') {
    return { radius: H.big.radius, time: H.big.time, gravity: H.big.gravity, drag: H.big.drag, reach: H.big.reach };
  }
  if (key === 'hop') return { hop: H.hop };
  return {};
}
