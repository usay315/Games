// URL の ? で切りかえるもの（ふだん遊ぶときは何もつけない。確認と計測のためのスイッチ）
//
// 見た目の新しい機能（CONFIG の各 on がまだ false のもの）
//   ?vs=1          ぜんぶ ON（?vs=0 でぜんぶ OFF）。対象：足の接地・顔の表情・待つ間のくせ・打球の手ごたえ・ひっさつの見せ場・光
//   ?look=1|0      光（ふちの光・つや・色の仕上げ）だけを切りかえる。?lookOff=rim,gloss,lut は、その部分だけ消す
//   ?kime=0        ひっさつの前の決めポーズだけを消す
// 画質と素材
//   ?quality=high|normal|light|lowest|off   画質を決める（?post=0 は off と同じ）
//   ?ktx2=0        コートの質感に KTX2 を使わない
//   ?nomodels      GLB を読まず、手づくりの形だけで描く
//   ?crowd=0|1     観客のざわめきの音を選ぶ
// 確認と計測
//   ?perf=1        fps・描画の回数・GPU の使用量を画面に出す
//   ?bench=1       同じ試合を自動で回して重さを測る（?secs= ?me= ?cpu= ?court= ?weather= で条件を変える）
//   ?sim=1         描画と音を止める。道具の balance コマンドが、試合を早送りするときに使う
//   ?debug=1       光の調整パネルを出す
//   ?demo=0        タイトルの後ろのデモ試合を止める
export const query = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);

// 描画せずに試合だけを早送りするとき true
export const SIM = query.get('sim') === '1';

// まだ ON にしていない機能のスイッチ。優先順は、その機能だけのパラメータ（own）→ ?vs → CONFIG の on
export function featureOn(feature, own) {
  for (const key of [own, 'vs']) {
    const value = key ? query.get(key) : null;
    if (value === '1') return true;
    if (value === '0') return false;
  }
  return !!feature?.on;
}
