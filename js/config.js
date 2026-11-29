// 調整用の数字はすべてここにまとめています。
// 数字を変えるだけで遊び心地が変わります（単位はメートル・秒）。
export const CONFIG = {
  // コート（実際のテニスコートと同じ大きさ）
  court: {
    length: 23.77,        // ベースラインからベースラインまで
    singlesWidth: 8.23,
    doublesWidth: 10.97,
    serviceLine: 6.40,    // ネットからサービスラインまで
    netCenter: 0.914,     // ネットの高さ（まん中）
    netPost: 1.07,        // ネットの高さ（はし）
  },

  physics: {
    gravity: 9.8,
    bounceY: 0.72,        // バウンドの高さ（1に近いほど高くはねる）
    bounceXZ: 0.80,       // バウンド後のスピードの残り具合
    ballRadius: 0.09,     // 見やすさのため実物より大きめ
  },

  player: {
    speed: 6.2,           // 走る速さ
    accel: 32,            // 走り出し・止まるときの反応
    reach: 1.55,          // ラケットが届く距離
    sweetSpot: 0.85,      // いちばん良い当たりになる体からの距離
    justTol: 0.2,         // ジャストになる距離の幅（緑の輪の太さの半分）
    jamDist: 0.35,        // ボールの通り道がこれより体に近いと「ちかい！」
    swingWindow: 0.25,    // スワイプしてから当たり判定が続く時間
    assistDefault: false, // いどうアシストの初期値
    assistSpeedRate: 0.9, // アシスト中の走る速さ（倍率）
  },

  shot: {
    slowTime: 1.55,       // ゆっくりスワイプ：相手コートに届くまでの時間
    fastTime: 0.95,       // はやいスワイプ：相手コートに届くまでの時間
    depthSlow: 8.0,       // ゆっくり：ネットからの深さ
    depthFast: 10.2,      // はやい：ネットからの深さ
    aimSpread: 0.9,       // 左右にどこまで打ち分けられるか（1でサイドラインぴったり）
    netMargin: 0.25,      // ネットの上をどれくらい余裕をもって越えるか
    errorBase: 0.5,       // タイミングがずれたときのブレ（ゆっくり）
    errorPower: 2.4,      // タイミングがずれたときのブレ（はやい）
  },

  serve: {
    tossHand: 1.3,        // トスを上げる高さ
    tossSpeed: 6.5,       // トスの勢い（大きいほど高く上がる）
    apexWindow: 0.1,      // いちばん上から何秒以内ならジャスト
    slowTime: 1.05,       // ゆっくりサーブが届くまでの時間
    fastTime: 0.72,       // はやいサーブが届くまでの時間
    boxDepth: 0.8,        // サービスラインから手前どれくらいを狙うか
    errorBase: 0.4,
    errorPower: 1.8,
  },

  cpu: {
    speed: 5.4,           // 走る速さ（下げると左右に振りやすい）
    accel: 26,
    reaction: 0.28,       // 打たれてから動き出すまでの時間
    reach: 1.5,
    error: 0.7,           // コースのブレ
    stretchError: 1.6,    // 体勢をくずされたときに増えるブレ
    aggression: 0.55,     // 空いているコースを狙ってくる確率
    minTime: 1.05,
    maxTime: 1.5,
    homeZ: 12.3,          // 待つ位置（ネットからの距離）
    serveDelay: 1.2,      // サーブを打つまでの間
    serveTimes: [0.85, 1.1], // CPUのファーストサーブが届くまでの時間（はやい〜おそい）
    serveFirstError: 0.55, // ファーストサーブのブレ
    serveSecondError: 0.25, // セカンドサーブのブレ
  },

  swipe: {
    minDist: 0.05,        // スワイプと判定する長さ（画面の高さに対する割合）
    slowSpeed: 0.8,       // これより遅いスワイプ＝いちばん弱い球
    fastSpeed: 4.0,       // これより速いスワイプ＝いちばん強い球
  },

  timing: { pointDelay: 1.8, faultDelay: 1.2 },
};
