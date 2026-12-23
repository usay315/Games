// イベント球（ハプニング。docs/gacha-events.md の 4）：ときどき 試合の きまりが ハチャメチャに なる 5つ
// ・ここは 表と 計算だけ（帯・ルーレット・点数板の しるしは js/main.js、物理は js/stages.js・js/ball.js、風は js/weather.js）
// ・どこで：サバイバルの ルーレットの 4つめの 枠（CONFIG.happen.surv）・フリーたいせんの「おまつりルール」（1ゲーム ごとに ミニ ルーレット）
//   タワー・トーナメント・練習・デモは いままでどおり
// ・CPU も 同じ 物理で 読む（js/ball.js の stepBall・predict）ので、ちゃんと 打ち返せる
// ・数は CONFIG.happen。アイコンは js/icons.js（hap〜）。お金 0・素材 0（音は いまの もの）
import { CONFIG } from './config.js';

// name：帯と 点数板の しるし・icon：js/icons.js・say：はじめの ロボマルの 1行（{ロボ} は js/navi.js が 話す人で かえる）
//   space：うちゅうコートでも おきるか（うちゅうは もう ふわふわ・空気が ないので 風も ない）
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

// その コートで おきる ハプニング（not：さっきの ハプニングは のぞく。おまつりルールの 2ゲームめ から）
export function happenList(court, not = null) {
  const space = court === 'space';
  const ks = HAP_KEYS.filter((k) => (!space || HAPPENINGS[k].space) && k !== not);
  return ks.length ? ks : HAP_KEYS.filter((k) => !space || HAPPENINGS[k].space);
}
export function happenFor(court, not = null, rnd = Math.random) {
  const ks = happenList(court, not);
  return ks[Math.floor(rnd() * ks.length) % ks.length];
}

// 物理の つまみ（js/stages.js の setMods）。null は ふだんどおり
//   floaty：うちゅうの 重力・とどくまでの 秒・ジャンプ（CONFIG.space）・radius：ボールの 大きさ（見た目・地面・ネット）
//   time・gravity：でかボールの ゆっくり（うちゅうと かさなる ときは うちゅうの まま）・drag：空気の ていこう・reach：とどく 距離・hop：はねる 高さ
export function hapPhys(key, H = CONFIG.happen) {
  if (key === 'float') return { floaty: true };
  if (key === 'big') {
    return { radius: H.big.radius, time: H.big.time, gravity: H.big.gravity, drag: H.big.drag, reach: H.big.reach };
  }
  if (key === 'hop') return { hop: H.hop };
  return {};
}
