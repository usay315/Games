// URL の ? で切りかえる設定。確認と計測のためのもので、ふだん遊ぶときは何もつけない
//
// まだ既定で有効にしていない見た目の機能（CONFIG の各 on が false のもの）
//   ?vs=1|0        まとめて有効、または無効にする。対象は、足の接地、待つ間のくせ、顔の表情、打球の手ごたえ、
//                  必殺ショットの見せ場と決めポーズ、キャラの光
//   ?look=1|0      キャラの光（ふちの光・つや・色の仕上げ）だけを切りかえる
//   ?lookOff=rim,gloss,lut   キャラの光のうち、書いた部分だけを消す
//   ?kime=0        必殺ショットの決めポーズだけを消す
// 画質と素材
//   ?quality=high|normal|light|off|lowest   画質を固定する。保存してある設定より優先する
//   ?post=0        ?quality=off と同じ
//   ?ktx2=0        コートの質感に KTX2 を使わず、JPG を読む
//   ?nomodels      GLB を読まず、コードで作った形だけで描く
//   ?crowd=0|1     観客のざわめきの音を選ぶ
// 確認と計測
//   ?perf=1        fps・描画の回数・GPU の使用量を画面に出す
//   ?bench=1       同じ試合を自動で進めて重さを測る。?secs=（5〜120秒）で長さを、
//                  ?me=・?cpu=（キャラ）、?court=・?weather=（コートと天気）で条件を変える
//   ?sim=1         描画と音を止める。tools/pipeline の balance が、試合を早送りするときに使う
//   ?debug=1       光の調整パネルを出す
//   ?demo=0        タイトルの後ろのデモ試合を止める
// このほかに ?u= がつくことがある。新しい版を読みこみなおすときに js/ui/update-check.js がつけるもので、値は使わない
export const query = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);

// ゲームの版（index.html の importmap が、このファイルにつけた ?v=）。道具のページやテストのように、つけずに読んだときは空
export const VERSION = new URL(import.meta.url).searchParams.get('v') || '';

// 描画せずに試合だけを早送りするとき true
export const SIM = query.get('sim') === '1';

// まだ既定で有効にしていない機能を使うかどうか。
// 機能ごとのパラメータ（own）、?vs、CONFIG の on の順に見て、先に決まったものを使う
export function featureOn(feature, own) {
  for (const key of [own, 'vs']) {
    const value = key ? query.get(key) : null;
    if (value === '1') return true;
    if (value === '0') return false;
  }
  return !!feature?.on;
}
