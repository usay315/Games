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
    backRoom: 7.5,        // ベースラインの後ろに下がれる距離（ロブを追いかけられる）
    wet: { dark: 0.16, gloss: 0.6 }, // ぬれた コート（ハプニング天気の あめ。js/scene.js）：色を こく・ざらざらを へらす わりあい
  },

  physics: {
    gravity: 9.8,
    ballRadius: 0.09,     // 見やすさのため実物より大きめ（地面に着く高さ・見た目）
    realRadius: 0.0335,   // 本物のボールの半径（回転の計算に使う）
    drag: 0.0206,         // 空気の抵抗：0.5×空気の密度×抵抗係数0.55×断面積÷重さ（1/m）
    magnus: 0.0374,       // 回転で曲がる力：0.5×空気の密度×断面積÷重さ（1/m）。強さは回転の量で決まる
    magnusScale: 1.15,    // 回転の効きを少しだけ大げさに（子どもにも違いが見えるように）
    spinDecay: 4.0,       // 回転が弱まる速さ（秒）
    friction: 0.55,       // コートとボールのまさつ（ハードコート）
    restitution: 0.78,    // 上下のはね返り
    // ハプニング天気（js/stages.js・js/weather.js が 試合の 前に かえる。ふだんは 0・1）
    wind: { x: 0, z: 0 }, // かぜ（m/s。＋x＝右、＋z＝手前）。js/ball.js の air
    grip: 1,              // キャラの 走りだし・止まりの 速さに かける（あめで すべる。自分も CPU も）
    windK: 1,             // 風で 球が 曲がる 大きさに かける（いま 飛んで いる 球だけ。ギアの ウインドフェザー：来る 球が 曲がりにくい）
    // うちゅうコート（js/stages.js が かえる。ふだんは 1）：timeK＝ボールが とどくまでの 秒に かける（重力を 下げた ぶん ゆっくり）・jumpK＝ジャンプの 高さ
    timeK: 1,
    jumpK: 1,
    // イベント球（ハプニング。js/stages.js が かえる。ふだんは 1）：reachK＝ラケットが とどく 距離に かける（自分も CPU も）・hop＝バウンドの 高さ（倍）
    reachK: 1,
    hop: 1,
  },

  // 球種：回転の量（rad/s。プラス＝トップスピン、マイナス＝バックスピン）と、軌跡の色
  //   回転があると空気の力で曲がり（トップスピンは沈む、バックスピンは浮く）、バウンドも変わる
  //   （トップスピンは高く前にはねる、スライスは低くすべる、ドロップは止まる）
  // 軌道の線・ボールの帯の ふち（js/trajectory.js・js/effects.js）：コートと にた色の線でも 見えるように、こい紺の ふちを しく
  //   caseWidth：線より これだけ太く（画面の点）・caseAlpha：ふちの こさ（線の こさに かける）・ribbonEdge：帯の はばの うち ふちの わりあい（かた方）
  //   away：ひっさつの帯・輪の色が コートと にた色あい（hue 度より近い）なら、明るさを light まで上げる（キャラの色は そのまま、うすい色で 見せる）
  traj: { caseColor: 0x0d1426, caseWidth: 7, caseAlpha: 0.8, ribbonEdge: 0.22, ribbonEdgeAlpha: 0.85, away: { hue: 40, light: 0.8 } },

  //   色（線・帯・ラケットの光）：3つの コート（青・赤土・みどり）の どれとも ちがう 色あいに する（12/5。青い線が ハードに、
  //   オレンジが クレーに、みどりが しばふに まぎれて 見づらい、と言われた）。白は コートの線と まぎれるので つかわない
  kinds: {
    flat:  { spin: 50,   color: 0xff2f6d }, // 強打・サーブ：回転が少なく速い（あか）
    spin:  { spin: 300,  color: 0xffe03a }, // トップスピン：ネットの上を高く越えて、沈んで、高くはねる（きいろ）
    slice: { spin: -170, color: 0x5fffd0 }, // スライス：低く浮いて飛び、低くすべる（ミント）
    lob:   { spin: 180,  color: 0xb57bff }, // ロブ：高く上げて頭をこえる（トップスピンロブ。むらさき）
    drop:  { spin: -260, color: 0xffa3ec }, // ドロップ：強い逆回転で、ネットぎわに止まる（うすい ピンク）
  },

  player: {
    speed: 6.2,           // 走る速さ
    accel: 32,            // 走り出し・止まるときの反応
    reach: 1.55,          // ラケットが届く距離
    sweetSpot: 0.85,      // いちばん良い当たりになる体からの距離
    justTol: 0.28,        // ジャストになる距離の幅（緑の輪の太さの半分）
    jamDist: 0.35,        // ボールの通り道がこれより体に近いと「ちかい！」
    swingWindow: 0.25,    // スワイプしてから当たり判定が続く時間
    assistDefault: false, // いどうアシストの初期値
    assistSpeedRate: 0.9, // アシスト中の走る速さ（倍率）
    diveReach: 1.1,       // 飛びこんで届く、ふつうより遠い距離
    diveSpeed: 7,         // 飛びこむ勢い
    diveRecover: 0.9,     // 飛びこんだあと、起き上がるまで動けない時間
  },

  shot: {
    slowTime: 1.55,       // ゆっくりスワイプ：相手コートに届くまでの時間
    fastTime: 0.95,       // はやいスワイプ：相手コートに届くまでの時間
    depthSlow: 6.6,       // ゆっくり：ネットからの深さ（サービスライン 6.4m のすこし奥。前後のまん中くらい）
    depthFast: 10.2,      // はやい：ネットからの深さ（ベースラインは 11.9m）
    depthMin: 4.4,        // 鋭い角度でも、ネットからこれより近くには落とさない（ドロップは別）
    edgeMargin: 0.5,      // いちばんかたむけたとき、サイドラインのこれだけ内がわをねらう（m）
    angleFrom: 0.5,       // スワイプのかたむき（0〜1）がこれをこえると、手前に落ちはじめる
    angleSpan: 4.0,       // 横にこれだけ（m）動く球で、いちばん手前に落ちる
    angleShort: 3.6,      // 鋭い角度のとき、手前にする量（m）
    netMargin: 0.25,      // ネットの上をどれくらい余裕をもって越えるか
    curveSpin: 320,       // カーブ（キャラの curve 5）：スライス・ドロップの横回転。ねらった所へ、外から曲がりこんで落ちる
    reachStat: 0.07,      // リーチ：ステータス1つで、ラケットが届く距離を何倍ふやすか（ロボマル 5 で 1.14倍）
    diveStat: 0.15,       // リーチ：ステータス1つで、飛びこめる距離を何 m ふやすか
    errorBase: 0.5,       // タイミングがずれたときのブレ（ゆっくり）
    errorPower: 2.4,      // タイミングがずれたときのブレ（はやい）
    slipRate: 0.5,        // ジャストでないとき、コースが別のレーンにずれる確率（ずれが大きいほど上がる）
    lobRate: 0.45,        // ジャストでないとき、ふわっとロブになる確率（ずれが大きいほど上がる）
    diveShaky: 0.5,       // 飛びこんで打ったときに増える不安定さ
    smashHeight: 2.3,     // これより高い球は自動でスマッシュ
    jumpHeight: 3.0,      // これより高い球はジャンプしてスマッシュ
    jumpShotHeight: 1.45, // 強いショット（速いスワイプ・U I O）でこれより高い球はジャンプショット
    reachHigh: 4.0,       // ジャンプして届くいちばん高い打点
    justWindow: 0.1,      // 「ポン」の前後この秒数以内に押せばジャスト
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
    sweet: 0.9,           // CPUがいちばん打ちやすい距離（ここまで引きつけて打つ）
    error: 0.7,           // コースのブレ
    stretchError: 1.6,    // 体勢をくずされたときに増えるブレ
    aggression: 0.45,     // 空いているコースを狙ってくる確率
    minTime: 1.05,
    maxTime: 1.5,
    homeZ: 12.3,          // 待つ位置（ネットからの距離）
    serveDelay: 1.2,      // サーブを打つまでの間
    dive: 0.7,            // CPUが飛びこんで届く、ふつうより遠い距離
    diveRecover: 1.0,     // CPUが飛びこんだあと、起き上がるまで動けない時間
    netRush: 0.35,        // 短い球を打ったあと、ネットに出てくる確率
    approachRate: 0.3,    // 攻めの球を打ったあと、ネットに詰めてくる確率
    sliceRate: 0.25,      // ふつうのラリーでスライスを打つ確率
    serveTimes: [0.85, 1.1], // CPUのファーストサーブが届くまでの時間（はやい〜おそい）
    serveFirstError: 0.55, // ファーストサーブのブレ
    serveSecondError: 0.25, // セカンドサーブのブレ
  },

  // ミス（アウト・ネット・サーブの フォルト）：打ち方と 来た球の きびしさで おきる（js/miss.js）
  //   しあいだけ（れんしゅう・はじめての れんしゅう・ひっさつ・ミラクルカウンターは ミスしない）
  //   数字は ミスする 確率（0〜1）の もと。いくつかの わけを 足して、max で おさえる。いちばん 大きい わけが「なぜ ミスしたか」
  miss: {
    me: {
      timing: [0.04, 0.2],  // はやい・おそい：ずれが 小さい〜大きい（q 1 → 0.2）
      far: 0.14,            // とびこみ・とおくて 打ちにくい
      power: 0.08,          // 強く ふる（power 0.6 → 1 で 0 → これ）
      edge: 0.07,           // ライン ぎりぎりを ねらう（aim 0.6 → 1）
      pace: 0.06,           // はやい球を 打つ（miss.pace の 速さ）
      justK: 0.3,           // ジャストのときは 強く・ぎりぎり・はやい球の ミスが これだけに
      offK: 0.7,            // はやい・おそいの ときの 強く・ぎりぎり・はやい球
      max: 0.42,
    },
    serve: {
      base: 0.04,           // ジャストで ふつうの つよさでも、ときどき
      power: 0.16,          // 強い サーブ（power 0.5 → 1 で 0 → これ）
      timing: 0.4,          // トスの いちばん上から ずれた（1 - q）
      justK: 0.45,          // ジャストのときの 強い サーブ
      second: 0.45,         // セカンドサーブは ていねいに（これだけに）
      max: 0.65,
    },
    cpu: {
      base: 0.025,          // じぶんから ミス（つよさ・テクニックで かわる：cpu.mod.cpuErr と cpuLevels.miss を かける）
      stretch: 0.1,         // くずされた（はしらされた。stretch 1 で）
      pace: 0.07,           // はやい球
      deep: 0.04,           // ベースラインの うしろへ さげられた
      attack: 0.03,         // あいた ところを ねらった（せめた）
      rally: [4, 0.006, 0.05], // ラリーが これより ながいと 1かいごとに ふえる（いちばん 多くて）
      dive: 0.08,           // とびこんで 打った
      special: 0.1,         // ひっさつ・ミラクルカウンターを かえした
      max: 0.4,
      serve: [0.26, 0.06],  // ファースト・セカンドサーブの フォルト（cpu.mod.cpuErr を かける）
    },
    pace: [18, 30],         // はやい球：来た球の 速さ（m/s）が これの あいだで 0 → 1
    long: [0.15, 1.1],      // アウト：ベースライン（サーブは サービスライン）の 外へ 何 m（ぎりぎりが 多い）
    wide: [0.12, 0.8],      //         サイドライン（サーブは ボックスの よこ）の 外へ 何 m
    netDepth: [0.3, 1.0],   // ネット：ネットの すぐ むこう 何 m を ひくく ねらう
    // わけ ごとの ミスの かたち（net：ネット・long：ながい アウト・wide：よこの アウト）
    types: {
      early: [0.15, 0.5, 0.35], late: [0.45, 0.15, 0.4], far: [0.5, 0.25, 0.25],
      power: [0.05, 0.75, 0.2], edge: [0.05, 0.15, 0.8], pace: [0.5, 0.3, 0.2],
      base: [0.4, 0.35, 0.25], stretch: [0.45, 0.35, 0.2], deep: [0.5, 0.3, 0.2], attack: [0.15, 0.35, 0.5],
      rally: [0.4, 0.35, 0.25], dive: [0.5, 0.3, 0.2], special: [0.4, 0.4, 0.2],
    },
  },

  // CPUのつよさ（タイトルで選ぶ）。数字は「ふつう」に対する倍率（returnRate は必殺ショットを返す確率そのもの）
  cpuLevels: {
    // specialNeed：CPU の必殺ショットに要るゲージの数を、これだけふやす・へらす。miss：CPU の ミス（アウト・ネット・フォルト。config の miss）に かける
    easy:   { label: '弱い', speed: 0.86, reaction: 1.5,  error: 1.5, aggression: 0.5, shotTime: 1.12, dive: -0.3, returnRate: 0.15, specialNeed: 2, miss: 1.1 },
    normal: { label: 'ふつう', speed: 1.0,  reaction: 1.0,  error: 1.0, aggression: 1.0, shotTime: 1.0,  dive: 0,    returnRate: 0.35, specialNeed: 0, miss: 1 },
    hard:   { label: '強い', speed: 1.12, reaction: 0.65, error: 0.6, aggression: 1.5, shotTime: 0.9,  dive: 0.3,  returnRate: 0.55, specialNeed: -1, miss: 0.75 },
  },

  // CPU の必殺ショット：余裕をもって打てた球でゲージがたまり、たまったら、くずされていない球で打つ
  // ひっさつショットの型（キャラごと。js/characters.js の special.kind。動きは js/specials.js・設計は docs/specials-12.md）
  //   出し方（ゲージ・レーン・ジャスト）は全員同じ。CPU も同じ型を使う。CPU が返せる確率（cpuLevels.returnRate）は どの型も同じ
  //   time：届くまでの時間にかける（自分のひっさつ。special.time が 1）。cpuTime：CPU のひっさつ（子どもが返せるよう、1 に近く）
  //   12/13：CPU が つよすぎた ミオ（ズバリ 1.0→1.25）・フワリ（すりぬけ 0.95→1.25）・キング（きょだい 1.0→1.05）と、
  //   テクを 上げた レックス（メテオ 1.0→1.05。CPU の ときは つよく ならない ように）を ゆっくりに。
  //   自分で 使う レックスは メテオを 少し 速く（1.0→0.92）（docs/plan.md の バランス調整）
  //   12/14：まだ つよかった リン・ミオ・CPU の レックス。ズバリ 自分 0.95→1.05・CPU 1.25→1.4・すみからの はば 0.35→1.2 m（ゆっくりに する だけでは 下がらなかった）・
  //   CPU の メテオ 1.05→1.15・落ちる 時間 cpuFall 0.46→0.55。リン・ミオが CPU の ときは テク 5 でも ★の 数を へらさない（js/main.js の cpuNeed）。
  //   ふわふわは ためしに 遅く・深く したが かわらなかった ので もとの まま
  //   phys：飛ぶ計算の球種（回転）。side：横回転（大きいほど曲がる。ねらった所に落ちるよう計算する）
  //   bounce：1回目のバウンドのあと { h：高さ, v：前への速さ } にかける
  //   color：軌跡・光の色（キャラの special.color があれば、そちら）。shake：画面のゆれ（0.3 まで。酔わないように）
  //   trail：小さな玉の軌跡の形（js/effects.js：fire・drive・laser・star・dots・plain）。desc：ずかん・キャラ選びの ひとこと
  //   hint：CPU が打ったとき、名前の下に出す ひとこと（どう返すか）
  specialKinds: {
    // ユウ：いなずまのように ジグザグ。at：向きを変える時（届くまでの時間の わり合い）・swing：横に ふる はば（m）
    zigzag:   { label: 'ジグザグ', time: 1.0,  cpuTime: 1.05, phys: 'flat', color: 0xffd23f, shake: 0.3, trail: 'star', at: [0.3, 0.58], swing: 1.7, hint: 'しるしを 見て！', desc: 'いなずまのように ジグザグに とぶ' },
    // ガク：おもい 火の玉。返されると、返した球が よわくなる（back：そのときの深さ・時間）。push：はじかれて うしろへ（m）
    heavy:    { label: '重い',   time: 0.95, cpuTime: 1.0,  phys: 'flat', bounce: { h: 1.2, v: 1.1 }, color: 0xff6a1f, shake: 0.3, trail: 'fire', back: { depth: [5.2, 6.8], time: 1.45, side: 1.6 }, push: 0.6, hint: '返すと 弱い球に なるよ', desc: '重い 火の玉。返しても 弱い球に なる' },
    // ハル：いちばん速い。はねると加速して ひくく すべる
    sonic:    { label: 'ソニック', time: 0.8,  cpuTime: 0.95, phys: 'spin', bounce: { h: 0.7, v: 1.3 }, color: 0x9b5cff, shake: 0.2, trail: 'drive', hint: '速い！ 早めに かまえて', desc: '一番 速い。はねると さらに かそく' },
    // リン：はねのように ふわふわ ゆれて、ネットの前に ポトリ。depth：ネットからの深さ
    //   sway：ゆれ はば（m）・waves：ゆれる回数・every：ねらいなおす間かく（秒）・until：ゆれるのを やめる時
    feather:  { label: 'ふわふわ', time: 2.1,  cpuTime: 1.75, phys: 'flat', bounce: { h: 0.3, v: 0.25 }, color: 0x17a2a2, shake: 0.1, trail: 'dots', depth: [2.4, 3.4], sway: 1.3, waves: 1.5, every: 0.1, until: 0.78, hint: '前に 走って！', desc: '羽のように ふわふわ ゆれて ネットの 前に ポトリ' },
    // シノブ：3つに分かれる（にせもの2つ）。spread：にせものの はなれ方（m）・grow：分かれ終わる時・poof：にせものが消える時
    clone:    { label: '分身', time: 0.95, cpuTime: 1.0,  phys: 'flat', color: 0x9b5cff, shake: 0.2, trail: 'drive', spread: 1.6, grow: 0.35, poof: 0.8, hint: 'かげが ある のが 本物！', desc: 'ボールが 3つに ふえる！ 本物は 1つ' },
    // レックス：高く上がって、いんせきのように落ちる。up：てっぺんまでの秒・apex：てっぺんの場所（落ちる所までの わり合い）・fall：てっぺんから落ちる秒（cpuFall：CPU）
    meteor:   { label: 'メテオ',   time: 0.92, cpuTime: 1.15, phys: 'flat', bounce: { h: 1.3, v: 0.9 }, color: 0xff5a1f, shake: 0.3, trail: 'fire', up: 0.95, apex: 0.72, fall: 0.38, cpuFall: 0.55, hint: 'しるしの ところへ！', desc: '高く 上がって いんせきのように 落ちる' },
    // ルイ：とちゅうで消えて、べつの所から あらわれる。hide・show：消える・あらわれる時・shift：ずれる はば（m）
    warp:     { label: 'ワープ',   time: 1.0,  cpuTime: 1.05, phys: 'flat', color: 0xff5fd2, shake: 0.15, trail: 'dots', hide: 0.3, show: 0.66, shift: 1.7, hint: 'しるしを 見て！', desc: 'とちゅうで 消えて べつの ところから 出てくる' },
    // ロボマル：ネットの手前で止まって ためる → ビーム。near：止まる所（ネットまでの m）・hold：止まる秒・fire：発射してから届くまで（秒。cpuFire：CPU）
    charge:   { label: 'ビーム',   time: 0.9,  cpuTime: 1.0,  phys: 'flat', bounce: { h: 0.6, v: 1.1 }, color: 0x4de8ff, shake: 0.2, trail: 'laser', near: 1.3, hold: 0.55, fire: 0.3, cpuFire: 0.38, hint: '線の 先へ！', desc: 'ネットの 前で 止まって ためて ビーム！' },
    // ミオ：あいてから いちばん遠い すみへ。margin：ラインの内がわ（m）・short：手前の すみの深さ・shortTime：そのときの時間（わり合い）
    pinpoint: { label: 'ズバリ',   time: 1.05, cpuTime: 1.4,  phys: 'flat', color: 0xffc23a, shake: 0.15, trail: 'star', margin: 1.2, short: 2.6, shortTime: 1.5, shortBounce: { h: 0.45, v: 0.3 }, hint: 'すみへ 走って！', desc: '相手から 一番 遠い すみを ズバリ' },
    // キング：ボールが きょだいに。scale：大きさ・grow：大きくなる秒・stun：はねたら あいてが よろける（秒・足の速さ）
    giant:    { label: 'きょだい', time: 0.95, cpuTime: 1.05, phys: 'flat', bounce: { h: 1.2, v: 1.0 }, color: 0xffd23f, shake: 0.3, trail: 'plain', scale: 3.2, grow: 0.25, stun: { t: 0.6, k: 0.5 }, hint: 'はねたら よろけるよ', desc: 'ボールが きょだいに！ はねると 相手が よろける' },
    // タツ：たつまきで 大きく まがる（外に出ると思ったら 中に入る）
    tornado:  { label: 'たつまき', time: 1.0,  cpuTime: 1.05, phys: 'flat', side: 1500, color: 0x6fe3ff, shake: 0.2, trail: 'dots', hint: '曲がるよ！', desc: 'たつまきで 大きく 曲がる' },
    // フワリ：ネットを すりぬける ゆうれいボール。depth：落ちる深さ（ネットから）・alpha：うすさ
    phase:    { label: 'すりぬけ', time: 0.85, cpuTime: 1.25, phys: 'flat', bounce: { h: 0.45, v: 1.05 }, color: 0xc9b6ff, shake: 0.15, trail: 'dots', depth: [6.5, 8.5], alpha: 0.5, hint: 'ネットを すりぬける！', desc: 'ネットを すりぬける ゆうれいボール' },
  },

  cpuSpecial: {
    need: 6,              // ゲージの数（キャラのテクニックで ±1・CPU のつよさの specialNeed で変わる。2〜9）
    time: 0.85,           // 届くまでの時間（自分の必殺ショット 0.75 より少しおそく：返せるチャンスを残す。つよさの shotTime をかける）
    depth: [9.6, 10.6],   // ネットからの深さ（m）
    side: [2.4, 3.5],     // あなたのいない側の、まん中からの位置（m。シングルスのラインは 4.1m）
    maxStretch: 0.45,     // これよりくずされているときは打たない
  },

  // ミラクルカウンター（②）：CPU の ひっさつを「ポン（ジャスト）」で 返すと 出る（docs/next-ideas.md）
  //   stars：ジャストの ★+1 に くわえて ふえる ★・stop／slow／slowScale：止まる秒 → スローの秒と 時間の進み
  //   shot：返した球（ひっさつ返し）。スワイプした がわ（まん中なら あいての いない がわ）の 深い すみへ 速く
  //     side：まん中からの 横（m）・depth：ネットからの 深さ（m）・time：届くまでの 秒（キャラの はやさを かける）・err：ぶれ
  //   returnAdd：CPU が 返せる わり合い（cpuLevels の returnRate ＝ ひっさつと 同じ）に たす数。ふつうの球より 返しにくく、ひっさつより 返しやすい
  //   cam：ボールに 寄る カメラ（dur：秒・back／up：ボールの うしろ・上・amount：どこまで 寄るか 0〜1・hold：寄ったままの わり合い）
  miracle: {
    stars: 2,
    stop: 0.1, slow: 0.25, slowScale: 0.2,
    shot: { side: [2.4, 3.4], depth: [9.8, 10.8], time: 0.85, err: 0.12 },
    returnAdd: 0.25,
    cam: { dur: 1.0, back: 3.4, up: 1.3, side: 0.8, amount: 0.8, hold: 0.45 },
    color: '#6ff7ff',
  },
  // 合体ワザ（② の 2だんめ。名前は js/combos.js）：ミラクルカウンターで、あいての ひっさつと 自分の ひっさつが 合体する
  //   飛び方は ミラクルカウンターの 球（miracle.shot）の まま。帯と 光の つぶが 2人の ひっさつの 色、音は 2人の ひっさつの 音
  //   spx：ひっさつの 型 → 音（js/sound.js の spx の 名前）。gap：2つめの 音までの 秒
  //   stripe：帯の 色が 入れかわる 速さ（1秒に なんかい）。burst：光の つぶの かず
  //   はっけんした かずの トロフィーは js/trophies.js
  combo: {
    spx: { zigzag: 'zap', heavy: 'boom', sonic: 'whoosh', feather: 'wind', clone: 'poof', meteor: 'boom', warp: 'poof', charge: 'laser', pinpoint: 'sparkle', giant: 'thud', tornado: 'wind', phase: 'ghost' },
    gap: 0.18,
    stripe: 9,
    burst: 48,
  },

  // キャラの 登場（C）：キャラ選び・ずかんで えらぶと、台座へ 登場する（型は js/characters.js の entrance。動きは js/entrance.js）
  //   dur：秒・h：上から 落ちる 高さ（m）・from：よこから 来る はなれ（m）・depth：下から 出てくる ふかさ（m）・turns：回る 回数
  //   shake：着地の ゆれ・boom：ドシンの 音の 大きさ（0〜1）・hide：けむりの あと 出てくるまでの 秒・look：見まわす 角度・sway：ゆれ（m）
  //   poke：つつく（bubble：ふきだしの 秒・tickle：何回 つづけて つつくと くすぐったいか・within：つづけて と みなす 秒）
  entrance: {
    jumpIn: { dur: 0.75, from: 2.4, h: 1.5 },
    drop: { dur: 0.5, h: 3.2, shake: 0.12, boom: 0.5 },
    dash: { dur: 0.6, from: 4.5, turn: 0.3 },
    twirl: { dur: 0.9, turns: 2, h: 0.4 },
    smoke: { dur: 0.75, hide: 0.3, h: 1.4, shake: 0.05, boom: 0.25 },
    bigDrop: { dur: 0.6, h: 5, shake: 0.32, boom: 1 },
    magic: { dur: 0.55 },
    rise: { dur: 0.95, depth: 2.1 },
    search: { dur: 1.1, look: 0.7 },
    roar: { dur: 1.1, shake: 0.16, boom: 0.6 },
    fly: { dur: 1.25, h: 4.2 },
    float: { dur: 1.4, depth: 1.8, sway: 0.25 },
    poke: { bubble: 2.4, tickle: 5, within: 1.2, tickleText: 'くすぐったいよ〜！' },
  },
  // ④ ロボマルの ふきだし（js/navi.js）：画面の 左・点数板の 下に 顔と 1行。コーチ ON の コツ・あいての ★・けっかの ひとこと
  //   who：ふだん 話す人。alt：who が 試合に 出ているときの かわり（前から じゅんに、試合に 出ていない人）
  //   ending：{ロボ}・{ロボね} の 語尾（ロボマル：「…ロボ！」）。hold：出ている 秒。delay：点の 大きな 文字の あと 何秒で 出すか
  //   praise：けっかの ひとことで ほめる さかいめ（rally：ラリー 何かいから・just：ジャスト 何かいから・minRally：「いちばん ながい ラリー」を 言う さかいめ）
  navi: {
    who: 'robo', alt: ['haru', 'yu'],
    ending: { robo: ['ロボ', 'ロボ'], other: ['よ', 'ね'] },
    hold: 2.8, delay: 0.7,
    praise: { rally: 10, just: 5, minRally: 3 },
  },

  swipe: {
    tapPx: 18,            // これより短い動きはタップ（自分の所からまっすぐ打つ）
    resolvePx: 130,       // ふつうは指を離したときに向きを決める。これ以上動かしたらその時点で決める
    sideAngle: 15,        // （むかしの3レーンの区切り。いまは使わない）
    deadAngle: 4,         // まっすぐ上からこの角度（度）までは、まん中
    maxAngle: 50,         // この角度（度）以上かたむけると、いちばん左・右。そのあいだは角度に合わせて細かく
    slowSpeed: 0.8,       // これより遅いスワイプ＝いちばん弱い球
    fastSpeed: 4.0,       // これより速いスワイプ＝いちばん強い球
  },

  // 縮む輪と「ピッ・ピッ・ポン」
  signs: {
    ringSpeed: 3.0,       // 縮む輪の速さ（1秒あたり何メートル縮むか）
    showTime: 1.2,        // ジャストの何秒前から縮む輪を出すか
    beeps: [0.6, 0.3],    // 「ピッ」を鳴らすタイミング（ジャストの何秒前）
  },

  // 必殺ショット：相手を崩して、光ったレーンにジャストで打つと出る
  special: {
    gap: 3.0,             // （直前の2球を別のレーンに打ち、最後が左右のどちらか＝「振った」ときだけチャンス）             // CPUがレーンからこれ以上はなれていたら「がら空き」
    weakStretch: 0.6,     // CPUがこれ以上くずされて打った球のあとも「がら空き」
    timing: 0.1,          // 「ポン」の前後この秒数以内なら必殺ショット（ジャストと同じ）
    returnRate: 0.35,     // （いまは cpuLevels の returnRate を使う）必殺ショットをCPUが返せる確率
    charge: 3,            // 必殺ショットに必要なジャストの数（ひっさつゲージ）
    netZ: 6.5,            // CPUがネットからこれより近いと「ロブチャンス」
    deepZ: 14.6,          // CPUがネットからこれより遠いと「ドロップチャンス」
    time: 0.75,           // 必殺ショットが届くまでの時間
    depth: 10.3,
    slowmo: 0.3,          // スローモーションの速さ（1＝ふつう）
    slowmoTime: 0.5,      // スローモーションの長さ（秒）
  },

  // 戦術（一流の考え方：ラリーはクロスが基本、向きを変えるのは余裕があるとき、短い球は攻める、
  //   ドロップは「相手が深く・自分がコートの中」、ロブは「相手がネットにとても近い」か「自分がピンチ」）
  tactics: {
    shortBounce: 7.9,     // ネットからこれより近くにバウンドする球は「みじかい球」（攻めるチャンス）
    netZ: 6.5,            // 相手がネットからこれより近い＝ネットに出ている（パッシングのチャンス）
    closeNetZ: 4.2,       // さらに近い＝攻めのロブのチャンス
    deepZ: 13.7,          // 相手がネットからこれより遠い（ベースラインの約1.8m うしろ）＝深い
    pinchDist: 4.5,       // ボールを打つ場所まで、これより遠く走らないといけない＝ピンチ
  },

  timing: { pointDelay: 1.8, faultDelay: 1.2 },

  // 画面の文字（js/main.js）。ゲームの名前は、タイトルのロゴ・ホーム画面のアイコンに使う（変えるときは ここと、index.html の <title>・manifest.webmanifest。アイコンは build icon.app で作り直す）
  ui: {
    title: 'フィーバー！ラリーカップ', titleEn: 'FEVER RALLY CUP', short: 'フィーバーカップ', // short：ホーム画面のアイコンの下の名前
    guideServes: 2,       // 操作の帯：はじめの サーブ これだけ出して、うすく消える
    guideIdle: 8,         // これだけ（秒）さわらないと、また出す
    unlockHold: 2,        // タイトルの かぎを これだけ（秒）長押しで「ぜんぶ かいほう」（おうちの人用。もう一度で もとにもどす）
  },

  // UI-3 さわって 楽しい（js/uifx.js・docs/ui-look.md）
  uifx: {
    balls: [3, 5],        // ガット反発：ボタンを はなしたとき 指の 所から とぶ 小さい ボールの かず
    ballMax: 12,          //   同時に 出す ボールの 上限（使いまわす）
    ballSpeed: [260, 460], //  とぶ 速さ（px/秒）
    ballGravity: 1500,    //   下へ ひっぱる 強さ（px/秒²）
    ballLife: 0.65,       //   消えるまでの 秒
    smash: 0.35,          // スマッシュで スタート：ロゴと ボタンが 回りながら 奥へ とぶ 秒（ワイプと 重ねる）
    confetti: 60,         // 音階の ロゴ：ぜんぶ つついたときの 紙ふぶきの かず
  },

  // 動きの仕上げ（js/avatar.js・js/effects.js）
  anim: {
    racketScale: 1.25,    // ラケットの大きさ（グリップを中心に。頭の大きいキャラなので、本物の割合だと小さく見える）
    lookSpeed: 9,         // 頭がボールを追う速さ（大きいほどすぐ向く）
    lookYaw: 0.79,        // 頭と首で左右に向ける角度（ラジアン。約45度）
    lookUp: 0.44,         // 頭を上下に向ける角度（約25度）
    bankK: 0.012,         // 横に加速したときのかたむき（加速 1m/s² あたり）
    bankMax: 0.21,        // いちばんかたむく角度（約12度）
    bankSpeed: 8,         // かたむきが追いつく速さ
    swooshTime: 0.15,     // 打ったあと、ラケットの光の帯をのばす時間（秒）
    swooshFade: 0.12,     // 帯が消えるまでの時間（秒）
    readyBounce: 0.035,   // 待つ構えで、ひざでリズムをとる大きさ（ラジアン）。0＝止まる
    readyBounceSpeed: 5,  // そのリズムの速さ（|sin| なので 5 で 1秒に約1.6回）
    offHand: 1,           // 待つ構えで、ラケットを持たない手をラケットののどにそえる強さ（0〜1）
    blobSize: 1.3,        // 足元の丸い影の大きさ（m）。どの画質でもいつも出す
    blobAlpha: { noShadow: 1, shadow: 0.7, ao: 0.45 }, // そのこさ：本物の影なし（いちばん軽い）・影あり（軽い・なし）・影と AO あり（高・ふつう）
    diveKeys: { push: 0.07, fly: 0.2, land: 0.32 }, // 飛びこみ：けりだす・宙（いちばん横）・着地 の 時こく（秒）
    diveRise: 0.22,       // 飛びこみ：寝た姿勢から、しゃがんだ姿勢まで起き上がる時間（秒）。とちゅうで 手で おし上げる
    diveSettle: 0.25,     // 飛びこみ：しゃがんだ姿勢から、構えにもどる時間（秒）。動けるようになる瞬間に構えになる
    // Phase 5：スイング（ため → ボールが届く瞬間に合わせて前へ振る → 反対の肩まで振りぬく）
    swingFwd: 0.075,      // ためから当たるまでの前への振りの時間（秒）。ボールが届くこの秒数前から振りはじめる
    swingLate: 0.02,      // 先読みできずに当たったとき（押した瞬間にもう届く・サーブ）、当たる姿勢になるまでの時間
    swingWait: 0.12,      // 振りはじめたのに当たらないとき、当たる直前の姿勢で待つ長さ（こえたら空振りで振りぬく）
    lag: 1,               // 体の部分ごとの時間のずれ（腰・脚が先、腕とラケットはおくれる）の強さ。0＝ずれなし
    ik: 1,                // 腕をボールへのばす強さ（0〜1）
    path: 0.85,           // ラケットの芯を、決めた通り道（js/avatar.js の RACKET_PATH）へのばす強さ（0〜1）
    ikFrom: -0.1,         // 当たる何秒前から腕をボールへ向けはじめるか
    ikTo: 0.12,           // 当たってから何秒で、ふつうの振りぬきにもどすか
    lungeReach: 0.95,     // 体の中心からこの距離（m、横から見た）より遠いボールは、体ごと近づいて打つ
    lungeMax: 0.45,       // 体ごと近づく、いちばん大きい距離（m）
    shuffleMax: 4.6,      // 横へこの速さ（m/s）までは、ネットを向いたまま横歩き（サイドステップ）。速いときは走る
    backpedalMax: 3.2,    // うしろへこの速さまでは、小またのうしろ歩き。速いときは走る
    snapMax: 0.6,         // 打った瞬間、ボールの絵をラケットの芯へ寄せる、いちばん大きい距離（m。ボールの動き＝計算は変えない）
    snapTime: 0.1,        // 寄せたボールの絵が、本当の位置にもどるまでの時間（秒）
    serveJump: 0.34,      // サーブで打つときのジャンプの高さ（m）。トス（約3.45m）に子どもの手は届かないので、少しでも近づける
    smashJump: 0.34,      // スマッシュで打つときのジャンプの高さ（m）。前へ振りはじめるときにとぶ
    // VS-2 足を 地面に 止める（js/feet.js・docs/quality-up.md）。骨入りの モデルの 脚だけ。tools/motion-studio.html で 前と 後を ならべて 見る
    feet: {
      on: false,          // いつも 止めるか。false の 間は URL に ?vs=1 の ときだけ（見本の スイッチ。iPad で よいと 決まったら true）
      blend: 0.12,        // 止める・止めない が かわる 時間（秒）。飛びこみ・サーブ・ポーズ・とぶ 間は 止めない
      // ゆっくり 動く とき（待つ・横歩き・うしろ歩き・止まる）：1歩ずつ 置く
      lead: 0.1,          //   足を 置く 場所を、進む 向きへ この 秒 ぶん 先に（ついて いる 間に まん中を 通りすぎる）
      step: 0.11,         //   置いた 足が 置きたい 場所から この m より はなれたら、ふみだす（速さ 1m/s ごとに stepK m ふやす）
      stepK: 0.03,
      settle: 0.035,      //   止まって いて この m より ずれて いたら、settleT 秒 たって から 足を そろえる
      settleT: 0.18,
      turn: 0.6,          //   足の 向きが この ラジアン（約35°）より ずれたら ふみかえる
      swing: 0.24,        //   1歩の 時間（秒）。速いほど 短く（1m/s ごとに swingK 秒）。いちばん 短くて swingMin
      swingK: 0.022,
      swingMin: 0.12,
      liftLead: 0.15,     //   1歩の はじめと 終わりの この 割合は、足を 上げ下げ するだけ（横へ すらない）
      aim: 0.6,           //   着く 場所を 決めなおすのは 1歩の この 割合まで（のこりは 決めた 場所へ ゆっくり 下ろす）
      lift: 0.045,        //   足を 上げる 高さ（m。速さ 1m/s ごとに liftK ふやす。いちばん liftMax）
      liftK: 0.012,
      liftMax: 0.1,
      catchK: 0.35,       //   走る 動きから 1歩に もどる ときの 1歩：遠さ 1m ごとに catchK 秒 長く・catchLift m 高く
      catchLift: 0.25,
      moveDip: 0.03,      //   動いて いる 間は 腰を この m 下げる（ひざを まげて すり足）
      // 走る とき：モデルの 走る 動きで 足が 地面に ついた 所に 止める
      runFrom: 3.0,       //   走る 動きに する 速さ（m/s）：runFrom で はじまり runTo で ぜんぶ（前・ななめ。横歩き・うしろ歩きは shuffleMax・backpedalMax まで）
      runTo: 4.6,
      runOn: 0.55,        //   走る 動きの 重さが これより 大きい ときは、走る 動きの 足で 止める（小さい ときは 1歩ずつ）
      down: 0.035,        //   ついた：足首が 立った ときの 高さ ＋ この m より 低く、
      still: 1.6,         //   動きの 中の 足の 速さが この m/s より おそい
      up: 0.06,           //   はなれた：この m より 上がった（けりだしの つま先も）
      pivot: 0.02,        //   かかとが この m 上がったら、つま先を 止めて けりだす（足の 向きは roll 秒で 平ら → 動きの 向き）
      roll: 0.06,
      clear: 0.035,       //   速く 動く 足は 地面から この m まで うかせる（足の 速さが still から still＋clearV m/s で 0 → clear）
      clearV: 1.0,
      drift: 0.32,        //   止めた 場所から この m より はなれたら はなす
      release: 0.09,      //   はなして から 動きの 足へ もどる 時間（秒）
      reach: 0.985,       // 脚を のばす いちばん 長い 割合。とどかない ときは 腰を 下げる（いちばん dropMax m）
      dropMax: 0.14,
      // 体の 向き・走りだしと 止まり
      twistMax: 1.85,     // 走る 向きへ 腰を ひねる いちばん 大きい 角度（ラジアン。約106°：横へ 走る ときに 足と 進む 向きを そろえる）
      chestMax: 0.85,     // 上半身を ネットの 向きへ もどす いちばん 大きい 角度（のこりは 体ごと 走る 向きへ）
      twistSpeed: 10,     // ひねりが 追いつく 速さ
      gaitT: 0.1,         // 歩き方（走る・横歩き・うしろ歩き）の 重さが かわる 時間（秒）
      backOn: 2.0,        // 進む 向きが 前から この ラジアン（約115°）より うしろなら、うしろ向きに 走る（もどすのは backOff より 前に なったら）
      backOff: 1.75,
      leanK: 0.006,       // 前後の 加速で 体を たおす 強さ（1 m/s² あたりの ラジアン）・いちばん 大きい 角度（約7°）
      leanMax: 0.12,
      brake: 14,          // 速さが この m/s² より 強く へる（急に 止まる）ときは、腰を brakeDip m 下げて ふんばる
      brakeDip: 0.05,
    },
  },

  // 画面（タイトル・メニューなど）：うしろでコートのまわりを回るカメラ。r＝コートのまん中からのはなれ具合（m）、y＝高さ、ly＝見る高さ、speed＝回る速さ（ラジアン/秒）
  screens: {
    // 回るカメラ：横（rx）・縦（rz）のはなれ具合（m）・高さ（y）・見る高さ（ly）・回る速さ（1秒あたりの角度）。ない画面は menu の値
    //   照明塔（はなれ 約22m・高さ 14m）より内側、観客席（横 11〜13m）より外側にする
    cam: {
      title: { rx: 13.5, rz: 20.5, y: 11, ly: 0, speed: 0.08 },
      menu: { rx: 13, rz: 18.5, y: 7, ly: 1, speed: 0.05 },
      free: { rx: 12, rz: 16.5, y: 5, ly: 1.2, speed: 0.04 },
      stage: { rx: 16, rz: 21, y: 5.5, ly: 3.4, speed: 0.06 }, // コート＆てんき：少し見上げて、空とコートの両方が見えるように
      tower: { rx: 15, rz: 20, y: 3.5, ly: 5.5, speed: 0.05 },  // タワーの地図：下から見上げる（空と照明塔）
      practice: { rx: 11, rz: 17, y: 8, ly: -1.5, speed: 0.04 }, // れんしゅう：コートの上のマトが見えるように、上から
      zukan: { rx: 12, rz: 16.5, y: 5, ly: 1.2, speed: 0.04 },
      shop: { rx: 12, rz: 16.5, y: 5, ly: 1.2, speed: 0.04 },
      cup: { rx: 14, rz: 19.5, y: 9, ly: 0.5, speed: 0.05 },  // トーナメント：コートを 上から（やぐらの うしろ）
    },
    // キャラ選びの3D：自分のキャラの前 dist m・高さ y から、ly の高さを見る。sway：左右に向きをかえる大きさ
    //   side：横長の画面で キャラを 左へ ずらす いちばん 小さい 量（m）。ふつうは 右の 板の 左の あきの まん中へ（スマホの 横は 板が 広い）
    //   studio：ゆうがた・よるでも キャラが はっきり 見えるように、空と地面の光・太陽を「はれ」へ よせる 強さ（0〜1）
    //   key：そのとき 太陽を よせる 向き（方角・高さ 度。方角 0＝手前 +Z・90＝+X）と 強さ（0〜1）・太陽を 強める 倍（boost）。155°・30°＝ネットの 側の 左上（カメラから 見て 左上。低めに して ぼうしの つばの かげを へらす）
    preview: { dist: 3.5, y: 1.25, ly: 0.95, side: 0.85, sway: 0.35, studio: 0.85, key: { az: 155, el: 30, k: 1, boost: 1.3 }, far: { dragon: 1.16, ghost: 1.3 } }, // far：背の高いキャラは はなれて撮る（タツは 頭と うでが 切れていた）
    // 画面のつなぎ（docs/screens-3d.md の A。js/transitions.js・js/director.js）
    // ボール・ワイプ：かくすまで inMs・見せるまで outMs（ミリ秒。合計 0.35〜0.45秒）。ball：ボールの大きさ（画面の高さに対して）
    wipe: { inMs: 200, outMs: 230, ball: 0.8 },
    // カメラの「シュッ」：画面が変わった時、dur 秒で 着く（さいごは ゆっくり）。lift：とちゅうで 上にふくらむ（m）
    swoop: { dur: 0.55, lift: 0.6 },
    // VS から試合へ：選手のうしろ back m・高さ y の 低い所から、試合のカメラへ dur 秒で 上がる。見る所は 選手の前 ahead m・高さ lookY
    //   delay 秒 止まってから（VS の かけらが とびちる間に、低い所からの 絵を 見せる）。ゆっくり出て ゆっくり止まる
    vsCam: { dur: 0.9, delay: 0.3, ease: 'inout', back: 3.4, y: 1.15, lookY: 1.2, ahead: 7, lift: 0.8 },
    // VS が われる：かけらの数・とぶ時間（ミリ秒）・とぶ遠さ（画面の大きさに対して）・回る角度・白く光る強さ
    shatter: { pieces: 8, ms: 620, fly: 0.75, spin: 28, flash: 0.75 },
    // 🎲 おまかせ（キャラ・コート・てんき）：カードを steps 回より 多く じゅんばんに 光らせて、ランダムな 1まいで 止まる
    //   光る 間は first：last の わりあいで だんだん ゆっくり。ぜんぶで time 秒（カードの 数に よらない）。止まって hold 秒 してから えらぶ
    roulette: { steps: 12, first: 0.05, last: 0.3, time: 1.5, hold: 0.25 },
  },
  // 画面ごとの「場所」（js/showcase.js・docs/screens-3d.md の B）。メニュー・タイトルの間だけ 出す（試合では かくす：描く回数を ふやさない）
  //   view：その画面の カメラ。pos（カメラの場所）・look（見る所）・fx／fy：見る所を 画面の どこに出すか（0 ＝ まん中、1 ＝ はし。板の 反対がわへ）
  //   横長（land）と 縦長（port）で べつ。sway：カメラを ゆっくり ゆらす はば（m）
  showcase: {
    // キャラ選びの台座（キャラの足もと）：高さ・半径。ring：ふちの 光る輪の 明るさ。rim：うしろからの 光（テーマ色）の 強さ
    pedestal: { h: 0.28, r: 1.25, ring: 2.2, glow: 0.55, rim: 2.6, spin: 0.25 },
    // タワー：10かいぶんの 段（下から 上へ 細く）。pos：場所（スタジアムの 外・左おく）。floorH：1かいの 高さ（m）
    tower: { pos: [-12, 0, -44], r: 4.6, shrink: 0.24, floorH: 2.5, won: '#ffd23f', now: '#ff6ad5', lock: '#34467e', blink: 2.2 },
    // 表彰台とカップ：pos（コートの左おく）・ry（向き）。cups：2い・1い・3い の場所に、スター・レジェンド・ルーキー
    podium: { pos: [-6.6, 0, -16.6], ry: 0.38, spin: 0.5, dull: '#6b7591' },
    // ロボマルの 球出し（れんしゅうの 画面・メニューで れんしゅうを 見せる間）：every 秒ごと。とぶ先・速さは practice.feed と同じ
    feed: { every: 1.2 },
    // メニュー（K-2）：おすすめの 帯の カードを every 秒ごとに 切りかえる（いちばん 多くて cards まい）。うしろの カメラも その 場所へ swoop 秒で。その 遊びの タイルが 光る
    menu: { every: 6, swoop: 1.1, cards: 4 },
    view: {
      tower: { land: { pos: [3, 1.5, 7], look: [-12, 13, -44], fx: -0.42, fy: 0.05 }, port: { pos: [3, 1.5, 9], look: [-12, 14, -44], fx: 0, fy: 0.45 }, sway: 0.5 },
      cup: { land: { pos: [-4.4, 0.75, -12.2], look: [-6.6, 1.55, -16.6], fx: 0, fy: 0.7 }, port: { pos: [-4.6, 0.75, -11.6], look: [-6.6, 1.55, -16.6], fx: 0, fy: 0.7 }, sway: 0.15 },
      // メニューで 見せるとき（おすすめの 帯の カードの 場所）。fx（横長）・fy（たて長）は 板の ない 所に 合わせて main.js の menuShift で かわる
      menuFree: { land: { pos: [3.2, 2.1, 6.6], look: [0, 1.25, 12.5], fx: 0.84, fy: -0.05 }, port: { pos: [2.5, 2.3, 5.4], look: [0, 1.1, 12.5], fx: 0, fy: -0.5 }, sway: 0.3 },
      menuTower: { land: { pos: [6, 1.8, 6], look: [-12, 14, -44], fx: 0.74, fy: 0.2 }, port: { pos: [5, 1.8, 9], look: [-12, 15, -44], fx: -0.1, fy: 0.62 }, sway: 0.5 },
      menuCup: { land: { pos: [-1.5, 2.2, -8.5], look: [-6.6, 1.0, -16.6], fx: 0.5, fy: -0.66 }, port: { pos: [-2.6, 1.8, -9.6], look: [-6.6, 1.3, -16.6], fx: 0, fy: -0.5 }, sway: 0.25 },
      menuPractice: { land: { pos: [6.5, 5, 13], look: [0, 0.6, -4], fx: 0.5, fy: 0 }, port: { pos: [4, 6, 15], look: [0, 0.4, -2], fx: 0, fy: -0.4 }, sway: 0.4 },
      menuShelf: { land: { pos: [2.4, 2.1, -8.4], look: [6.6, 1.4, -16.6], fx: -0.5, fy: 0 }, port: { pos: [2.4, 1.9, -10.4], look: [6.6, 1.5, -16.6], fx: 0, fy: 0.3 }, sway: 0.2 }, // トロフィー棚（ずかんの 棚と 同じ 物）
    },
    // ずかんの トロフィー棚（docs/screens-3d.md の E）：コートの 右おく（表彰台の 反対）。6×4 の くぼみに トロフィー（js/trophies.js の じゅん。いまは 21こ）
    //   cw・ch：くぼみの はば・高さ。board：くぼみの 下の 板（前に 名札）。post：たての 柱。depth：おくゆき。base：台。plate：名札の 大きさ。cupH：トロフィーの 高さ
    //   tiers：金・銀・銅の 色（とった トロフィー）。halo：うしろの まるい 光の 色（銀は 白だと トロフィーが 暗く 見えるので 水色）。glow：うしろの 光の 明るさ（fresh：新しい ものは ここまで 点めつ）
    //   dim：まだの くぼみの うしろの 色。dull：まだの トロフィー（灰色の かげ）。metal：とった トロフィーの 金ぞくの 強さ（1 だと 前の 景色が 映って 暗い）。spin：とった トロフィーが 回る 速さ。hop：タップで はねる 高さ
    //   カメラ：板（パネル）の ない あきに 棚が ちょうど 入る きょりから（margin：まわりの すきま。lift：見下ろす 高さ。sway：ゆらす はば）
    shelf: {
      cols: 6, rows: 4, // くぼみの かず（トロフィーは 24こまで。旗の 絵も 24こまで：js/flags.js）
      pos: [6.6, 0, -16.6], ry: -0.38, cw: 0.7, ch: 0.68, board: 0.22, post: 0.07, depth: 0.5, base: 0.3, plate: 0.17, cupH: 0.46,
      tiers: { gold: '#ffd23f', silver: '#dfe6f2', bronze: '#e8a065' }, halo: { gold: '#ffc21a', silver: '#8fbcff', bronze: '#ff8a3d' }, glow: 1.0, fresh: 1.9, dim: '#3a4670', metal: 0.6, dull: '#30364a',
      wood: '#2a3560', trim: '#ffc93c', spin: 0.6, hop: 0.12, margin: 1.22, lift: 0.4, sway: 0.12,
    },
  },
  // 育つスタジアム（js/flags.js・docs/screens-3d.md の E）：とった トロフィー 1こに 1本、その アイコンの 旗が 観客席の うしろに 立つ（試合中も 見える）
  //   palette：旗の 布の 色（トロフィーの じゅんに くりかえす）。grayK：まだの トロフィーの 絵の 暗さ（ずかんの 名札）。poleColor：ポールの 色
  //   pole：ポールの 太さ・高さ（m）。cloth：布の はば・高さ。wave：波の 大きさ（さきの はば m）・こまかさ・速さ
  //   stand：slots（右がわの 場所 [x, z]。左は 左右反対。立てる じゅん：おくの 観客席の うしろ（スコアボードの 横から 外へ）→ 横の 観客席の うしろ（おくから 手前へ））
  //          試合の カメラ（手前の うしろ）から 見える 所だけ。pop：生える 時間（秒）
  //   tower：タワーを クリアすると てっぺんに 🏆 の 旗（scale：大きさ。up：玉の 中心から ポールの 先までの 高さ）
  flags: {
    palette: ['#ff5a5f', '#ffb400', '#2ec4b6', '#7a5cff', '#3dbb6a', '#ff7ab6', '#ff8a3d', '#1e9bff'],
    grayK: 0.5, poleColor: '#dfe3ea',
    pole: { r: 0.05, h: 5.4 }, cloth: { w: 1.6, h: 1.0 }, wave: { amp: 0.14, k: 3.4, speed: 4.2 },
    stand: { slots: [[4.8, -25.3], [6.8, -25.3], [8.8, -25.3], [10.8, -25.3], [13.9, -14], [13.9, -11], [13.9, -8], [13.9, -5], [13.9, -2], [13.9, 1], [13.9, 4]], pop: 0.9 }, // 11か所 × 左右 ＝ 22本（トロフィーの かずまで。21こめ：なかま コンプリート）
    tower: { scale: 2, up: 3.6 },
  },
  // ラリー・フィーバー（js/fever.js・docs/next-ideas.md の ①）：heat ラリーで「ヒートアップ！」、at ラリーで「フィーバータイム！」（自分と CPU の 打った数。サーブも 1）
  fever: {
    heat: 5, at: 10,
    ribbon: [1.3, 1.6],   // ボールの光の帯の太さ（ヒートアップ・フィーバー）
    clap: [0.4, 0.6],     // 観客の手拍子の大きさ（ヒートアップ・フィーバー）
    bgmRate: 1.06,        // フィーバーの BGM の速さ（1 ＝ ふつう。曲を重ねると 拍が ずれるので、速さで もりあげる）
    inTime: 1.0, outTime: 0.8, // パーティーの光に なるまで・もどるまでの 秒
    // 照明と霧を まぜる色と、まぜる量（0〜1）。いまの コート×てんきの 光から まぜる
    party: { sky: '#ff7ad9', ground: '#6a46ff', sun: '#ffb3e6', fog: '#c77dff', amount: 0.42 },
    // ネオン：看板の文字（boards）と 壁の上のふち（edges）の 光の強さ。拍（bpm）に あわせて pulse の ぶん 明るく・暗く
    neon: { color: '#ff3fd2', boards: 0.75, edges: 2.4, pulse: 0.35, bpm: 128 },
    // フィーバーリング：半径・太さ（m）・高さ・左右に ゆれる はば（m）・ゆれる速さ（1秒あたりの 回数）
    //   hit：通ったと みなす 広さ（半径の 何倍。子ども向けに 見た目より 少し あまく）
    ring: { r: 0.85, tube: 0.08, y: 1.9, sway: 2.6, speed: 0.22, hit: 1.15, color: '#ff5ce1' },
  },

  // はじめての ひとこと（12/13・js/main.js の firstHint）：できるように なるまで、1しあいに 1回・repeat 回まで くりかえす（ボス・合体ワザは 1回）
  //   ringTag：フィーバーリングの 上に「ここを 通すと ★+1」を 出す フィーバーの 回数（1回 通せたら もう 出さない）
  //   starTip：左上の「ひっさつ」を タップした ときの ★の ためかたを 出して おく 秒
  hints: { repeat: 3, ringTag: 3, starTip: 6 },

  // チャンピオン・タワー（js/stages.js の TOWER）
  //   まけても つよさは かわらない（12/13：「まけると やさしく なる」は なくした。docs/plan.md の バランス調整）
  //   warn：ボスの らんにゅう（「けいこく！」）の秒。voice：「チャレンジャー！」の声を出す
  tower: { warn: 2.2, voice: true },

  // ⑤ ボス HP バトル（js/bosshp.js・js/main.js）：タワーの ちゅうボス（js/stages.js の TOWER で hp の ある かい）
  //   点の かわりに ボスの HP と じぶんの ハート。ポイントを とると ボスに ダメージ、とられると ハートが 1つ へる
  //   hearts：じぶんの ハート
  //   dmg：ポイントを とった ときの ダメージ。base に、マト（crit）・じぶんの ひっさつ（special）・ミラクルカウンター（miracle）の ぶんを 足す
  //   rage：HP が この わりあい いかに なると「いかりモード！」（ボスの コートに いかりゾーンが 出る）
  //   mark：ボスの コートの マト（r：はんけい m。x・z：置く はんい。ボスの いる 所から minGap m いじょう はなす）。label：上の 字の 大きさ・高さ
  //   zone：いかりゾーン（r：はんけい m。マトから gap m いじょう はなす）。ここに はねると ボスが ひっさつで かえしてくる
  //   crit：マトに あたった とき、ボスが うしろへ よろける つよさ（knockBack）
  bossHp: {
    hearts: 3,
    dmg: { base: 25, crit: 25, special: 25, miracle: 40 },
    rage: 0.5, rageDelay: 1.3, // rageDelay：いかりモードの 大きな 字を、ポイントの 字の あと この 秒で 出す
    mark: { r: 1.05, x: [0.8, 3.0], z: [4.2, 10.0], minGap: 1.6, color: 0xffb21a, label: 1.4, labelY: 1.25 },
    zone: { r: 1.55, gap: 1.0, color: 0xff3b2f },
    crit: { push: 0.7 },
  },

  // トーナメント（js/stages.js の CUPS・js/tournament.js）
  //   edge：CPU どうしの しあいで、ステータスの 星 1つの ちがいで かつ見こみが ふえる 分（0.5 から）。odds：かつ見こみの はば
  //   shuffle：くみあわせを きめるときの、顔が くるくる かわる 秒
  tournament: { edge: 0.04, odds: [0.25, 0.75], shuffle: 1.0 },

  // サバイバル（かちぬき。js/main.js の 画面 'surv'）：ハートが なくなるまで、1ゲームの しあいを つづける。何人 勝ちぬけるか
  //   hearts：はじめの ハート（まけると 1つ へる）。format：しあいの ながさ
  //   level：CPU の つよさ（js/stages.js の towerLevel）＝ [はじめ, 1人 勝つごとに ふえる, いちばん 上]
  //   boss：every 人目ごとに ボス（variants を じゅんに。らんにゅうの 演出・ボスの 曲）。level は ふつうより これだけ つよい。勝つと ハートが heal こ もどる（hearts まで）
  //   calm：さいしょの この 数の しあいは、ハプニング天気（風・雨・かみなり）を 出さない
  //   spin：つぎの あいて・コート・天気を きめる ルーレット（steps 回 かわる・first → last 秒で だんだん ゆっくり・ぜんぶで time 秒）
  //   gear：相手の ギア（G-2b。CONFIG.gear.cpuFav）＝ racket 人目から ラケット・shoes 人目から くつも。ボスは いつも 両方
  survival: {
    hearts: 3, format: 'game1',
    level: [0.2, 0.17, 2.6],
    boss: { every: 5, variants: ['gold', 'dark'], level: 0.3, heal: 1 },
    gear: { racket: 3, shoes: 6 },
    calm: 2,
    spin: { steps: 14, first: 0.05, last: 0.28, time: 1.6 },
  },

  // イベント球（ハプニング。js/happenings.js・docs/gacha-events.md の 4）：ときどき 試合の きまりが ハチャメチャに なる
  //   surv：サバイバルで 4つめの 枠（ハプニング）が 回る わりあい（calm の あと。ボスの しあいは なし）
  //   spin：おまつりルール（フリーたいせん）の ミニ ルーレット（サバイバルの spin と 同じ 書き方）・band：帯を 出して おく 秒
  //   big（でかボール）：radius＝ボールの 大きさ・time＝とどくまでの 秒・gravity＝重力（time² で わると 同じ 形の 山なり）・drag＝空気の ていこう・reach＝とどく 距離・sound＝はねる 音の 高さ
  //   hop（ぽよんぽよん）：はねる 高さ（倍）
  //   gold（ゴールデンタイム）：自分は ジャスト 1回で ★まんタン。cpu＝CPU が 余ゆうの ある 1球で たまる ★（ひっさつ がっせん）
  //   turn（かぜグルグル）：1点 ごとに 風が まわる 向き（8方向の いくつ。2 ＝ 90度）・level：風の 強さ（1〜3）
  happen: {
    surv: 0.34,
    spin: { steps: 10, first: 0.06, last: 0.24, time: 1.3 },
    band: 2.2,
    big: { radius: 2.5, time: 1.25, gravity: 0.64, drag: 1.0, reach: 1.25, sound: 0.62 },
    hop: 1.5,
    gold: { cpu: 3 },
    turn: 2, level: 2,
  },

  // コイン（js/coins.js・docs/gacha-events.md の 2）：どの 遊びでも もらえる。負けても 少し。ゲームの 中だけ（本物の お金・広告は ない）
  //   12/13：ためるのを 大変に した（負け 10→5・フリー 30→20・カプセル 50→100）。モードの 差を へらす ため サバイバルの ボスは 15→30（docs/plan.md の バランス調整）
  //   lose：しあいに 負けた（フリー・タワー・トーナメント・サバイバル。どれも 同じ）
  //   free：フリーたいせんで 勝った
  //   tower：base＋階×perFloor。ボスの 階は boss を たす。てっぺん（10階）は final を たす
  //   cup：1勝 win。決勝で 負けた（じゅんゆうしょう）は runnerUp。ゆうしょうは champ（決勝の 勝ちの かわり）
  //   surv：1人 勝ちぬく ごとに win。ボスに 勝つと boss を たす
  //   practice：マト当て・100回ラリーの きろく ÷ per（マト当ては 点、ラリーは 回）を min〜max に。tut：はじめての 練習を はじめて 終えた（2回め からは tutAgain）
  //   trophy：トロフィーを とった（tier ごと）。combo：合体ワザを はじめて 見つけた（1こ ごと）
  //   happen：ハプニングの しあい（イベント球）で 勝った
  //   bonus：コインが できる 前に 勝った 回数 × perWin（いちど だけ。いちばん 多くて max。多すぎると なかまカプセルが すぐ おわって しまう）
  //   count：けっかの 画面で 数え上がる 秒（はじめ・かかる 時間）
  // ミラクル新聞（docs/gacha-events.md の 5・js/newspaper.js）
  //   score：自分が 取った 点の すごさ（いちばん 大きい ものを 1つ）。どの 点も plain＋ラリーの 数。rally は minRally 回 から
  //   shots：1試合で 撮る 写真の 数の 上限（すごい 点が 出た ときだけ 撮りなおす。毎コマ 撮らない）
  //   snap：得点の カメラ（カットイン）が はじまって 何秒の コマを 撮るか（cutin.skipAfter と 同じ：それより 前は 画面を 押しても 飛ばせない）
  //   photo：写真の 長い 辺（px）・JPEG の 質。portrait：たて長の 画面は 2:3 で、下より（足まで 入れる）
  //   keep：ずかんで 見返せる 新聞の 数（この 端末の 中だけ）・popDelay：けっかの 画面に 小さな 新聞が 出るまでの 秒
  news: {
    score: { combo: 100, special: 80, miracle: 70, rally: 50, dive: 40, match: 30, plain: 10 },
    minRally: 10,
    shots: 4,
    snap: 0.5,
    photo: { long: 640, q: 0.82, portraitBias: 0.75 },
    keep: 5,
    popDelay: 1.1, // けっかの 画面が 出て 何秒で 小さな 新聞が 回って 出るか
  },
  coins: {
    lose: 5,
    free: 20,
    tower: { base: 20, perFloor: 5, boss: 50, final: 50 },
    cup: { win: 20, runnerUp: 30, champ: 60 },
    surv: { win: 15, boss: 30 },
    practice: { target: { per: 10, min: 3, max: 20 }, rally: { per: 5, min: 1, max: 20 }, tut: 50, tutAgain: 10 },
    trophy: { bronze: 50, silver: 80, gold: 120 },
    combo: 20,
    happen: 5,
    bonus: { perWin: 10, max: 600 },
    count: { delay: 0.9, time: 0.9 },
  },
  // なかまカプセル（js/capsule.js・js/machine.js・docs/gacha-events.md の 3）：コインで ハンドルを まわすと、なかまが 1人 出る
  //   cost：1回の コイン。rates：レア度ごとの でやすさ（％。画面にも 出す。レア度は js/characters.js の rarity）
  //   stamp：新しい なかまが 出なかった ときに 1こ。need こ たまると、つぎは かならず 新しい なかま
  //   lv：なかよし レベル（同じ キャラが また 出ると 1つ 上がる。max まで）
  //       star：1つ 上がる ごとに、とくいの ★に 足す 数（自分の キャラだけ。CPU は 変えない）。boost：タイプごとの とくい（足す ★を 分ける）
  //       Lv5 で ★＋2 ＝ パワーなら 球の 速さ 約12%・スピードなら 走る 速さ 約12%
  //       gold：この Lv から ラケットの 光の 帯が 金色。aura：この Lv から 登場で 光の つぶ。refund：Lv が もう 上がらない（max）ときに もどる コインの わりあい
  //   tier：レア度ごとの カプセルの 色（top：上の 半分・glow：光・name：画面の 名前）
  //   turn：ハンドルを スワイプで 1回 まわす 長さ（px。指で なぞった 長さを たす）
  //   time：カプセルが 出る（drop）・台座まで ころがる（roll）・ゆれて あく（shake）秒
  //   machine：マシンの 場所（台座の となり。キャラ選びの カメラから 見て 左）・大きさ・ハンドルを 回すと ゆれる 大きさ（rattle：ラジアン）
  //     code：プログラムで 描いた マシンの ハンドル・出口の 場所。glb：Tripo の マシン（prop.capsule_machine）の 向き（ry）・大きさ（scale）と、
  //     形の 中の ハンドル（横の 金の 板）・出口の 場所。crankYaw・chuteYaw：その 面の 向き（0 ＝ 前。-1.571 ＝ 形の +X の 面）。crankScale：ハンドルの 大きさ
  //   cam：マシンと 台座が あき（板の ない ところ）に 入る きょり（margin：すきま・lift：見下ろす 高さ・y：見る 高さ・pad：マシンの はしの 外の よゆう m）
  capsule: {
    cost: 100, // 12/13：50→100（集めるのを 大変に）
    rates: { 1: 65, 2: 27, 3: 8 }, // 12/13：60/30/10→65/27/8
    stamp: { need: 7 }, // 12/13：5→7（ぜんいん そろうまで 平均 約32回）
    lv: { max: 5, star: 0.5, gold: 3, aura: 5, refund: 0.5 },
    boost: { パワー: ['power'], スピード: ['speed'], テクニック: ['tech'], トリッキー: ['tech', 'curve'], ディフェンス: ['reach', 'speed'], バランス: ['power', 'speed', 'tech'] },
    tier: {
      1: { top: '#3d8bff', glow: '#7ab8ff', name: 'ノーマル' },
      2: { top: '#e9eef7', glow: '#bfe3ff', name: 'レア' },
      3: { top: '#ffd23f', glow: '#ffe98a', name: 'スーパーレア' },
    },
    turn: 520,
    time: { crank: 0.9, drop: 0.55, roll: 0.75, shake: 0.6 },
    machine: { pos: [2.15, 0, 13.0], ry: 0.35, scale: 1, rattle: 0.012,
      code: { crank: [0, 0.6, -0.43], chute: [0, 0.25, -0.45] },
      glb: { ry: 2.356, scale: 0.75, crank: [0.81, 0.6, 0], crankYaw: -1.571, crankScale: 1, chute: [0, 0.64, 0.74], chuteYaw: 3.1416 } },
    cam: { margin: 1.15, lift: 0.9, y: 1.05, near: 0.55, pad: 0.25 },
    // へんしんチケット（12/14・js/capsule.js）：カプセルの おまけ。タワー・トーナメント・サバイバルで 1回 つかえる
    //   drop：レア度ごとの [1まい 出る %, 2まいめも 出る %]（★★★は かならず 1まい）。へいきん 1回で 約 0.4まい
    //   kinds：どの へんしんが 出るか（わりあい）。強い ゴールド・ダークは 少なめ
    //   order：もって いる チケットを ならべる じゅん
    tickets: {
      drop: { 1: [25, 0], 2: [50, 10], 3: [100, 40] },
      kinds: { giant: 35, rampage: 35, gold: 15, dark: 15 },
      order: ['gold', 'dark', 'giant', 'rampage'],
    },
    // とくべつな ギア（G-2・12/14・docs/gear.md の 2）：カプセルの おまけ。レア度ごとに 出る %（もって いない ものから 1つ。ぜんぶ もったら もう 出ない）
    //   へいきん 1回 約 6.5%（ぜんいん そろうまで の 約 32回で 2つ くらい）
    gear: { 1: 3, 2: 8, 3: 30 },
    // 10回 まとめて（K-1・docs/kids-wishes.md）：cost コインで n 回（1回ずつは ふつうの くじ。スタンプ・Lv・おまけも 同じ）。さいごの 1回は ★ minLast いじょう
    //   10こ ならぶ カプセル（js/machine.js）：ring：台座から の きょり m・size：1こ の 大きさ（大きい カプセル を 1 として）
    //   open：1こ あける 秒（★★ いじょうは slow ばい。★★★ は カメラが よる）
    multi: { cost: 1000, n: 10, minLast: 2, ring: 0.8, size: 0.62, open: 0.32, slow: 2.2 },
    // スペシャルカプセル（K-1）：cost コインで 1回。★ tier かくてい（まだ いない キャラから。みんな いれば Lv が 上がる キャラ）＋ いろちがい 1つ
    //   いろちがい：skins の 色 × 12人（まだ もって いない ものから）。見た目だけ（CONFIG.variants の 色・ふちの 光・つぶ。強さは かわらない）
    //   おまけ（チケット・ギア）は ふつうの ★★★ と 同じ
    //   glow：マシンが 光る 色・rainbow：にじいろの カプセルの 色が 1秒で まわる 回数・confetti：かみふぶきを 何ばいに するか
    special: { cost: 1000, tier: 3, skins: ['gold', 'dark'], glow: '#ffd23f', rainbow: 0.6, confetti: 2 },
  },

  // マイせんしゅ（K-3・js/mychar.js・docs/kids-wishes.md）：子どもが じぶんで つくる 選手（1人）
  //   total：強さ 5つに わける ポイント（12人と 同じ 15。1つ 2〜5、カーブは 3〜5。いちばん 下は js/mychar.js の myRange）
  //   K-3b（js/myparts.js）：Tripo の 体に パーツを つける
  //   eyeAt：目の 高さ（頭の 点（下に たれる かみは のぞく）の あごから てっぺんまでの 何わり。体ごとに bodies で かえる）
  //   bodies：体ごと。faceDY・faceFar：顔写真（頭の 骨から 顔の まん中までの 高さ m・カメラの 遠さ）
  //     hat・hatUp：あたまの パーツを 何倍に・頭の 高さの 何わり 上に（かみが 多くて うもれる 体。ツインテール）
  //   parts：パーツごと。slot（あたま head・かお face・せなか back・こし hip）・fit：はかった はば（あたま・かおは 頭の はば、せなか・こしは 体の はば（むねの 高さ・腕を のぞく））の 何倍の 大きさに するか
  //     by：パーツの どの 長さを fit に 合わせるか（x はば・y 高さ・z おくゆき）・sink：あたまの パーツが 頭の てっぺんから しずむ わり（パーツの 高さの）
  //     yaw・rx：パーツを まわす 角度（度）。せなかは yaw 180（かざりの 面が うしろを 向く）。at：top＝パーツの 上の はしを むねの 上に（マント）・bottom＝下の はしを こしに（しっぽ）
  //     x・y・z：ずらす（はかった はば・高さの 何倍。z は はばの）
  my: {
    total: 15,
    eyeAt: 0.42,
    bodies: {
      bear: { eyeAt: 0.45, faceDY: 0.2, faceFar: 1.3 },
      fox: { eyeAt: 0.42, faceDY: 0.19, faceFar: 1.25 },
      space: { eyeAt: 0.42, faceDY: 0.17, faceFar: 1 },
      hero: { eyeAt: 0.42, faceDY: 0.17, faceFar: 1 },
      boy: { eyeAt: 0.4, faceDY: 0.17, faceFar: 1.1 },
      girl: { eyeAt: 0.42, faceDY: 0.17, faceFar: 1.1, hat: 1.3, hatUp: 0.12 },
    },
    parts: {
      cap: { slot: 'head', fit: 1.12, sink: 0.55 },
      crown: { slot: 'head', fit: 0.7, sink: 0.3 },
      horn: { slot: 'head', fit: 0.75, by: 'y', sink: 0.2, z: 0.18, rx: 12 },
      phones: { slot: 'head', fit: 1.3, sink: 0.85 },
      glasses: { slot: 'face', fit: 1.0, z: -0.36 }, // つるの 先が 顔の 前に くるので、うしろへ ずらす
      wings: { slot: 'back', fit: 2.8, yaw: 180, y: 0.1 },
      jet: { slot: 'back', fit: 1.4, yaw: 180 },
      cape: { slot: 'back', fit: 1.7, yaw: 180, at: 'top', y: 0.05, z: 0.45 }, // 体を つつむ ように 前へ
      ballpack: { slot: 'back', fit: 1.1, yaw: 180 },
      tail: { slot: 'hip', fit: 1.4, by: 'y', at: 'bottom', y: -0.2 }, // ねもとが 体がわ（+z）。上へ まがる
    },
  },

  // ビーチコート（js/beach.js。コートの色・物理は js/stages.js の COURTS.beach）。はじめて ビーチを えらんだときに 作る
  //   sandDetail：砂の写真の むらだけ もらう（暗い所 → 明るい所の 色・こさ）。色は コート・まわり・地面ごとに かける
  //   ground：まわりの 地面（砂はま）の 色。shore：島（砂はま）の はんけい m。木・観客席・照明塔は この中。外は 海（seaOuter まで）
  //   sea：あさい所 → ふかい所（deepAt m で ふかい色）の 色・つや・波の 凹凸の こさ・波の 絵 1まいの 大きさ m・波が ながれる 速さ
  //   foam：波うちぎわ（白い あわ・ぬれた 砂）の はば m・よせて かえす 大きさ m・その 秒
  //   lifeguard：見はり台・parasols：パラソル・surfboards：サーフボード の 場所 [x, z]（どれも コートの まん中を むく）
  //   waves：波の 音の 大きさ（観客の ざわめきの 下）
  beach: {
    sandDetail: [0xbdbdbd, 0xffffff, 1.2],
    ground: 0xf1dcae,
    shore: 54, seaOuter: 160,
    sea: { shallow: '#5fd8cc', deep: '#1f6fb8', deepAt: 92, rough: 0.14, wave: 0.6, tile: 7, speed: [0.012, 0.008] },
    foam: { width: 2.4, wet: 4.5, pulse: 0.6, period: 5.5 },
    lifeguard: [-17, -25],
    parasols: [[-27, -14], [28, -8], [-29, 8], [27, 14], [-11, -41], [12, -42]],
    surfboards: [[-8.4, -19.5], [8.4, -19.5], [-8.4, 19.5], [8.4, 19.5]],
    waves: 0.45,
  },

  // うちゅうコート（docs/space-court.md。コートの 色・物理は js/stages.js の COURTS.space、景色は js/space.js。はじめて えらんだときに 作る）
  //   gravity：重力（地球を 1 として）・time：ボールが とどくまでの 秒に かける（重力だけ 下げると ひくく 速く なるので、ゆっくりに する）
  //     たまの 高さは 地球の gravity × time² ≒ 0.9 倍・はやさは 1/time 倍。トスは 同じ 高さまで 上がる（いちばん上まで ゆっくり）
  //   jump：ジャンプの 高さ（スマッシュ・ジャンプショット。時間も time 倍）
  //   stars：星の かず・earth / planet：地球・わの ある 星 { az：方角（0＝相手の うしろ、－＝左）, el：高さ（度）, dist：きょり, r：大きさ（m） }
  //   meteor：流れ星の 間（秒）・ground：月の 地面の 色・crater：クレーターの かず（20m ごとの 絵）・tile：その 絵の 大きさ（m）
  //   lineGlow：コートの ラインの 光（色・強さ）・dust：バウンドの ほこりの 色
  space: {
    gravity: 0.45, time: 1.4, jump: 1.8,
    stars: 1800,
    earth: { az: -24, el: 15, dist: 150, r: 15, spin: 0.01 },
    planet: { az: 38, el: 24, dist: 155, r: 7, tilt: 0.42 },
    meteor: [3, 8],
    ground: 0xb8bcc8, crater: 26, tile: 20,
    lineGlow: [0x6fe3ff, 0.55],
    dust: 0xd6dae6,
  },

  // ハプニング天気（12/9。js/weather.js。どの てんきかは js/stages.js の WEATHERS）
  //   wind：speeds＝強さ 1〜3 の 風の 速さ（m/s）・every＝何点ごとに かわるか・flag＝旗の ゆれ（強さ 3 で amp×(1+flag)、速さ×(1+flag×1.5)）
  //     leaves＝木の葉の 数・size＝大きさ（m）・sound＝風の 音の 大きさ（強さ 3 で）・sky＝雲の 回る 速さ（度/秒。強さ 3 で）
  //   rain：count＝雨つぶの 線の 数・box＝ふる はんい（はば・高さ・おく m）・at＝その まん中（x, z）・speed＝落ちる 速さ（m/s）・len・width＝線の 長さ・太さ（m）
  //     slant＝風で ななめに（m/s）・alpha＝こさ・splash・splashAlpha＝コートの 水の 輪の 数・こさ・sound＝雨の 音の 大きさ
  //   storm：every＝ピカッの あいだ（秒。この はんいで ランダム）・flash＝光の 強さ（空と 光に 足す）・screen＝画面の 白さ（0〜1）
  //     thunder＝ゴロゴロまでの 秒（はんい）・thunderVol＝ゴロゴロの 大きさ・sound＝雨の 音（かみなりの ときは 少し 大きく）
  weather: {
    wind: { speeds: [4, 7, 10], every: 2, flag: 1.2, leaves: 90, size: 0.38, sound: 0.55, sky: 0.25 },
    rain: { count: 2000, box: [48, 22, 62], at: [0, 2], speed: 17, len: 0.75, width: 0.03, slant: 1.2, alpha: 0.42, splash: 380, splashAlpha: 0.6, sound: 0.5 },
    storm: { every: [8, 15], flash: 1.6, screen: 0.28, thunder: [0.5, 1.5], thunderVol: 0.9, sound: 0.62 },
  },

  // れんしゅう（js/practice.js・js/main.js）。あいては ロボマル（自分が ロボマルなら alt）
  //   feed：ロボマルが出す球。自分のコートの x（まん中から ±x m）・z（ネットから m）に、time 秒で とどく（ゆっくり）。delay：出すまでの秒
  //   next：1きゅう おわってから つぎまでの秒
  //   target（マトあて）：balls きゅう。マトは3つ（r：半径 m・pts：てん・color：いろ）。center：まん中（半径 × center）に あたると centerBonus てん
  //     combo：つづけて あてると 2こめから combo てんずつ ふえる（comboMax まで）。hitPad：あたりの はんいを これだけ ひろげる（m。子ども用）
  //     ふかい マト（deep）は ネットから deepZ m より おく。wall：まわりの 光の かべの 高さ・label：数字の 大きさ（うしろから 見ても わかるように）
  //   rally（100かいラリー）：goal かい（2人の 打った数）。marks：おいわいする かず
  //     ロボマルは あなたの近くへ ゆっくり かえす（time 秒・x：あなたの位置 × follow ± spread・z：ふかさ・err：ぶれ）
  //     speed・reach：ロボマルの 走る速さ・届く距離に かける（とりにくい球も ひろう）
  practice: {
    partner: 'robo', alt: 'haru',
    feed: { x: 2.8, z: [7.0, 10.2], time: [1.35, 1.6], delay: 1.0 },
    next: 1.1,
    target: {
      balls: 20, hitPad: 0.12, center: 0.4, centerBonus: 10, combo: 5, comboMax: 20, deepZ: 7,
      wall: 0.35, label: 1.5, labelY: 1.3, // マトの まわりの 光の かべの 高さ・上の 数字の 大きさ・高さ（m）
      marks: [
        { r: 1.15, pts: 10, color: 0x3da0ff },
        { r: 0.85, pts: 20, color: 0x3fbf4a },
        { r: 0.6, pts: 30, color: 0xff4d6a, deep: true },
      ],
    },
    rally: { goal: 100, marks: [10, 20, 30, 50, 75], time: [1.4, 1.65], follow: 0.6, spread: 1.0, z: [7.6, 9.6], err: 0.2, speed: 1.4, reach: 1.3 },
  },

  // タイトルの デモ試合（js/demo.js・docs/screens-3d.md の D）：タイトルの 間だけ、ランダムな 2人が 打ちあう（点は 数えない）
  //   delay：タイトルが 出てから はじまるまでの 秒・ready：サーブの 前に 位置に つく 秒・after：ラリーが おわってから つぎまでの 秒
  //   len：1ラリーで 打つ 回数（この 回数めで きめる）・special：きめる 球が ひっさつに なる わり合い・pair：何ラリーで 2人を 入れかえるか
  //   vol：打つ音・はねる音の 大きさ（試合に くらべて）・stop：ひっさつの 止まる 秒
  //   cam：カメラ（横長）。手前の はしの うしろ・高い所から 左右に ゆれる。a0：まん中の 角度・sway：ゆれる 角度・dist：はなれ（m）・y：高さ
  //     ly：見る 高さ・near：見る所を 手前へ（m。コートが ロゴの 下に おさまる）・speed：ゆれる 速さ・follow：見る所が ボールの 左右に よる 強さ
  //   port：たて長の カメラ（同じ 形）
  demo: {
    delay: 1.4, ready: 1.3, after: 1.5, len: [3, 8], special: 0.34, pair: 2, vol: 0.55, stop: 0.14,
    // sway：左右に ゆれる はば（ラジアン）。手前の 照明塔は ±0.74 の 方向・ほぼ 同じ きょり（22m）に 立つので、0.5 まで（前は 0.7 で、はしで カメラが 照明塔の 中に 入り、コートが 見えなく なった）
    cam: { a0: 0, sway: 0.5, dist: 22.5, y: 13, ly: 0.6, near: 3.8, speed: 0.09, follow: 0.25 },
    port: { a0: 0, sway: 0.45, dist: 22, y: 14, ly: 0.4, near: 4, speed: 0.08, follow: 0.2 },
  },

  // 新しい版の 見はり（main.js の checkUpdate）：公開中の index.html の main.js?v= を 見て、いまと ちがえば タイトルの 画面で 読みなおす
  //   開いたままの タブ（スマホ・タブレット）は 古い版の まま 動きつづけ、直した はずの ことが 直って いないように 見えた（12/9）
  //   first：開いてから 1回目を 見るまでの 秒・every：そのあと 何秒ごとに 見るか（タブに もどったときは すぐ 見る）
  update: { first: 20, every: 600 },

  // はじめての れんしゅう（チュートリアル。js/tutorial.js・docs/tutorial.md）：ロボマルが 1つずつ 教える 7だんかい
  //   はしる → うつ → ジャスト → ねらう → ★と ひっさつ →（つづける？）→ サーブ → ミラクル
  //   need：できたら つぎへ（かず）。tries：この 回数 やっても できなければ「だいじょうぶ、つぎ いくロボ！」で つぎへ
  //   give：この 秒数 たっても できなければ つぎへ（ボールが とんでいない あいだに しらべる）
  //   feed：ロボマルの 球出し（ゆっくり・あなたの よこへ）。x：あなたの 左右の 位置 × follow ± x・z：はねる ふかさ・time：とどくまでの 秒
  //   justWin：3〜7 の ジャストの はば（倍。輪が かさなって いる 時間が ながい）。slow：3 ジャストの 球の 時間（もっと ゆっくり）
  //   between：できた → つぎの だんかいまで（秒）。hello：はじめの あいさつの 秒
  //   run：コートの 光る まる（x, z。自分の コートは z が プラス）・r：まるの 半径（m）
  //   aim：あいての コートの マト（左・右）。r：半径（m。大きめ）。ななめいっぱいの 球は ネットから 5m くらいに おちる
  //   miracle：ロボマルの ゆっくり ひっさつ（kind：とび方。まっすぐ とぶ「おもい」・slow：時間に かける）
  //   match：おわったら「しあいを してみる」→ よわい CPU と 1ゲーム（cpu：あいての じゅん。じぶんと ちがう 人）
  tutorial: {
    checkpoint: 5,
    justWin: 1.6,
    feed: { x: 0.6, follow: 0.7, z: [8.4, 9.4], time: [1.7, 1.85], delay: 1.0 },
    slow: [2.0, 2.2],
    between: 1.8, hello: 2.6,
    run: { need: 3, give: 45, r: 0.8, spots: [[-2.4, 9.4], [2.4, 9.4], [0, 7.2]] },
    hit: { need: 3, tries: 8, give: 60 },
    just: { need: 3, tries: 12, give: 80 },
    aim: { need: 2, tries: 12, give: 80, r: 2.2, spots: [[-2.7, -6.2], [2.7, -6.2]] }, // ななめに うつと 角度が ついて 手前に おちる（shot.angleShort）ので、マトは 手前・大きめ
    special: { need: 1, tries: 10, give: 80 },
    serve: { need: 2, tries: 8, give: 70 },
    miracle: { need: 1, tries: 6, give: 70, kind: 'heavy', slow: 1.45, x: 0.4 },
    match: { level: 'easy', cpu: ['haru', 'yu', 'gaku'] },
  },

  // ダーク・ゴールドのキャラ（タワーのボス。js/variants.js）。新しいモデルは作らず、いまのキャラに色と光をかける
  //   desat：絵の色をうすめる量（0〜1）・tint：かける色・bright：明るさ・emissive：自分で少し光る色
  //   rim：体のふちの光（color・pow：大きいほど ふちだけ・k：強さ・pulse：ゆっくり明るく・暗く の幅・speed）
  //   spark：まわりの光のつぶ（n：数・size：大きさ m・r：半径 m・h：高さ m・speed：のぼる速さ m/秒・color）
  //   vs：VS の画面の うしろの色
  //   eyes：光る目（顔は絵なので、頭の骨に光る点を2つ。color・size m・x：顔のはば に対する目の位置・y：顔のまん中からの高さ m）。null は なし
  //   こわすぎないよう、ダークは黒・赤ではなく、むらさき・ピンクの光
  //   ちゅうボス（12/6）：きょだい・ぼうそう。色を かけないものは tint を書かない（rim・spark も なくてよい）
  //   size：体の大きさ（根っこごと。カメラ・足元の影も 合わせる）・mods：ステータスの数に かける（js/main.js の statMods の名前。
  //   reach：届く距離・speed：走る速さ・shotT：球が届くまでの時間・cpuErr：コースのブレ）・specialNeed：CPU のひっさつゲージの数に足す
  //   steps：きょだいの足音の すなぼこり（every 秒ごと・vy：強さ）・mark：おこりマーク（color・size m・x・y：頭の てっぺんからの ずれ m）
  //   spark の from: 'head'：頭の てっぺんから 出す・steam: true：足し算の光ではなく うすい白（湯気）
  //   band：らんにゅうの しましまの色・desc：ずかんの 一言
  //   me：へんしんチケット（12/14）で 自分が へんしん した ときに 足す 強さ（mods は 自分にも かかる）。meDesc：チケットの 一言
  //     charge：ひっさつの ★の 数に 足す（2 より 少なく ならない）・mul：statMods の 数に かける・add：statMods の 数に 足す
  //     （special：自分の ひっさつが とどく 時間・justWin：ジャストの はば 秒・shaky：コースの ずれ）
  //     cpuNeed：CPU の ひっさつに いる ★に 足す（相手の ★が たまりにくい）・coins：しあいの コインを 何ばいに するか
  //     強さは 自動バランス監査の --suite ticket で はかる（タワー 5・8・9・10階。ふつうの 子で +15〜25 くらい を めやすに）
  //     きょだいの mul.speed 1.11 は、mods の speed 0.9（CPU の ボス用）を 打ち消す（自分の ときは おそく しない）
  variants: {
    gold: { name: 'ゴールド', desat: 0.75, tint: 0xffdc70, bright: 1.6, emissive: 0x2a1b00, vs: '#c98f1c',
      rim: { color: 0xffe9a0, pow: 2.4, k: 0.85, pulse: 0.25, speed: 2.2 },
      spark: { n: 36, size: 0.1, r: 0.55, h: 2.1, speed: 0.55, color: 0xffe27a }, eyes: null,
      me: { charge: -1, add: { justWin: 0.03 }, mul: { shaky: 0.85 }, coins: 2 }, meDesc: '★が 早く たまる。ジャストも とりやすい。勝つと コイン 2ばい' },
    dark: { name: 'ダーク', desat: 0.6, tint: 0xa48cff, bright: 0.55, emissive: 0x0a0418, vs: '#4b2f8f',
      rim: { color: 0xc98cff, pow: 2.2, k: 0.65, pulse: 0.3, speed: 1.8 },
      spark: { n: 30, size: 0.14, r: 0.6, h: 1.9, speed: 0.35, color: 0xa874ff }, eyes: { color: 0xff8ae8, size: 0.06, x: 0.27, y: -0.075 },
      me: { mul: { special: 0.75 }, cpuNeed: 3 }, meDesc: 'ひっさつが 速い。相手の ★が なかなか たまらない' },
    // きょだい：体が 1.6ばい。届く距離は 少しだけ（強くなりすぎない）。大きいぶん 少し おそい。歩くと すなぼこり
    giant: { name: 'きょだい', size: 1.6, vs: '#2f9e6a', band: '#3dd68c', mods: { reach: 1.25, speed: 0.9 },
      steps: { every: 0.45, vy: 5 }, desc: '体が 1.6倍！ とどく はんいが 広い。でも 少し おそい',
      me: { mul: { speed: 1.11, reach: 1.15 }, add: { diveR: 0.5 } }, meDesc: 'とどく はんいが とても 広い。とびつきも 大きい' },
    // ぼうそう：赤オレンジに光って、頭から湯気と おこりマーク。速い球・速い足。でも あらっぽくて ミスも多い。ひっさつが すぐ たまる
    rampage: { name: 'ぼうそう', desat: 0.45, tint: 0xff6a48, bright: 1.06, emissive: 0x3a0a00, vs: '#e0601f', band: '#ff7a3d',
      rim: { color: 0xff5a2a, pow: 2.0, k: 1.0, pulse: 0.5, speed: 9 },
      // 湯気：頭の てっぺんから ぷしゅー（白い けむり。足し算の光では 昼に 見えないので、ふつうの うすい白）
      spark: { n: 14, size: 0.3, r: 0.13, h: 0.7, speed: 0.5, color: 0xffffff, from: 'head', steam: true }, eyes: null,
      mark: { color: 0xff3b5c, size: 0.3, x: 0.17, y: 0.0 }, // 頭の てっぺんの 高さから
      mods: { speed: 1.15, shotT: 0.93, cpuErr: 1.3 }, specialNeed: -2, desc: 'おこって ぼうそう中！ 速いけど、ミスも 多い',
      me: { mul: { speed: 1.05, shotT: 0.95, shaky: 1.1 } }, meDesc: 'とても 速い 球と 速い 足。ねらいは 少し ずれやすい' },
  },

  // ギア（ラケット・シューズ。12/14。docs/gear.md）：js/gears.js が つかう。そうびは 全員の キャラで 同じ（record.gear）
  //   name：名前・good／bad：いいところ・がまん する ところ（そうびの 画面に 出す）
  //   手に 入れ方（G-2・12/14）：shop（どうぐの おみせで 買う コイン）・reward（ごほうび：トロフィーの id〔js/trophies.js〕か 'space'〔うちゅうコートで 1回 勝つ〕）・capsule（なかまカプセルの おまけで ときどき 出る とくべつな ギア）
  //   ラケット：color（色）・trail（振った ときの 光の 帯）・spark（打った ときの つぶ）・size（大きさ）。std は キャラの ままの ラケット
  //   シューズ：model（Tripo の くつの 素材 id。読みこめた ときに はく）・color（上）・sole（底）・deco（読みこむ 前・読めない ときの かんたんな くつの かざり：spike・wing・spring・star・jet・bolt。js/shoes.js）。std は キャラの ままの くつ
  //     step：走ると 足元に 出る つぶ（G-3。js/specials.js の foot）。kind：dirt 土けむり・wind 風の すじ・boing はねる つぶ・star 星くず・jet ふんしゃ・spark 火花・feather 羽。c・c2：色
  //   fx：効き目。1つの 効き目は ★1つ（球の 速さ・走る 速さ 6%）より 小さく。「いいところ ＋ がまん」か「とくいな 場面だけ」
  //     ラケット：shotT（球が とどく 時間に かける。小さいほど 速い）・justAdd（ジャストの はば 秒に 足す。テクニック ★1つ＝0.015）・reach（とどく はんいに かける）
  //       hardT（自分の 強打・スマッシュの 時間に かける）・softErr（ロブ・ドロップの ずれに かける）・curve（スライス・ドロップの 曲がりに 足す。0〜1）
  //       rhythm（ジャストが つづく 1回ごとに 時間を へらす）・rhythmMax（何回ぶんまで）・offJustT（ジャストで ない 球の 時間に かける）
  //       miracleWin（相手の ひっさつを 返す ときの ジャストの はばに かける）・hardWin（相手の 強打・スマッシュを 返す ときに かける）・specialT（自分の ひっさつの 時間に かける）
  //     シューズ：speed（走る 速さに かける）・fwd／back（前へ・後ろへ 走る ときに かける）・dive（とびこめる きょりに 足す m。リーチ ★1つ＝0.15）
  //       start／stop（走りだし・止まりの はやさに かける）・noSlip（雨でも すべらない）・clayAcc（クレーで 走りだし・止まりに かける）・grass（しばふで 走る 速さに かける）
  //       space（うちゅうで 走りだし・止まりに かける）・spaceT（うちゅうで 自分の 強打・ふつうの 球・スマッシュの 時間に かける。うちゅうは 球が ゆっくりで 足の 速さが 効かない ので）・fever（ラリー・フィーバー 5回から 走る 速さに かける）・calm（フィーバーで ない ときに かける）
  //       windIn（風の 日、相手から 来る 球が 風で 曲がる 大きさに かける。自分の 球は 風が あっても ねらった 所に おちる ように 打つので、来る 球に かけた）
  //   強さは 自動バランス監査の --suite gear で はかる（ふだんの 場面で 勝率の 変化 ±5 くらいまで・とくいな 場面で +5〜12 を めやすに。
  //   ただし くつの 走る・止まる・すべらない は ボットの 勝率に ほとんど 出ない ので、手ざわりで きめる。12/14 の けっかは docs/gear.md の 進み具合）
  gear: {
    racket: {
      std:    { name: 'いつもの ラケット', good: 'キャラの ままの ラケット', bad: '', fx: {} },
      big:    { name: 'でかラケット', reward: 'tut', good: 'ジャストの わが 少し 広い・とどく はんいも 少し 広い', bad: '球が 少し おそい', color: 0x4fc3ff, trail: 0x9fe4ff, spark: 0xfff27a, size: 1.25, fx: { justAdd: 0.01, reach: 1.05, shotT: 1.04 } },
      rhythm: { name: 'リズムスター', reward: 'target100', good: 'ジャストが つづくほど 球が 速く なる', bad: 'ジャストで ない 球は 少し おそい', color: 0xff6ec7, trail: 0xff9ee0, spark: 0xb388ff, fx: { rhythm: 0.01, rhythmMax: 5, offJustT: 1.03 } },
      magma:  { name: 'マグマスマッシュ', shop: 350, good: '強打・スマッシュが 速い', bad: 'ロブ・ドロップが ずれやすい', color: 0xe0321b, trail: 0xff7a2a, spark: 0xffa21a, fx: { hardT: 0.95, softErr: 1.2 } },
      banana: { name: 'バナナカーブ', shop: 250, good: 'スライス・ドロップが よく 曲がる', bad: '強打が 少し おそい', color: 0xffd31a, trail: 0xfff07a, spark: 0xfff07a, fx: { curve: 0.3, hardT: 1.04 } },
      shield: { name: 'カウンターシールド', reward: 'combo1', good: '相手の ひっさつを 返す ときの ジャストの わが 広い', bad: 'ふだんは いつもと 同じ', color: 0x3a7bff, trail: 0xbfe0ff, spark: 0xdff1ff, fx: { miracleWin: 1.6 } },
      gold:   { name: 'ゴールドレジェンド', reward: 'champ', good: '金ピカ！ 打つと 金の つぶ', bad: '強さは いつもと 同じ', color: 0xffc83a, trail: 0xffe27a, spark: 0xffd23f, fx: {} },
      dragon: { name: 'ドラゴンフレイム', capsule: true, good: 'ひっさつショットが 速い', bad: 'ふつうの 球が 少し おそい', color: 0xb3261e, trail: 0xff5a1f, spark: 0xff8a1f, fx: { specialT: 0.95, shotT: 1.02 } },
      ice:    { name: 'アイスクリスタル', capsule: true, good: '相手の 強打・スマッシュを 返す ときの ジャストの わが 広い', bad: '自分の 強打が 少し おそい', color: 0x9fe8ff, trail: 0xe0fbff, spark: 0xffffff, fx: { hardWin: 1.4, hardT: 1.04 } },
    },
    shoes: {
      std:     { name: 'いつもの くつ', good: 'キャラの ままの くつ', bad: '', fx: {} },
      spike:   { name: 'クレースパイク', shop: 250, good: '雨でも すべらない・クレーで 走りだしが 速い', bad: 'しばふで 少し おそい', color: 0xc8642d, sole: 0x3a2a20, model: 'prop.shoe_spike', deco: 'spike', step: { kind: 'dirt', c: 0xb0653a, c2: 0x7a4a2c }, fx: { noSlip: true, clayAcc: 1.15, grass: 0.96 } },
      feather: { name: 'ウインドフェザー', shop: 300, good: '前へ 走るのが 速い・風の 日 来る 球が 曲がりにくい', bad: '後ろへ 走るのが 少し おそい', color: 0xe8fbff, sole: 0x3ec9bd, model: 'prop.shoe_feather', deco: 'wing', step: { kind: 'wind', c: 0xe8fbff, c2: 0x7ff0e0 }, fx: { fwd: 1.05, back: 0.96, windIn: 0.6 } },
      spring:  { name: 'スプリングホッパー', shop: 300, good: 'とびこめる きょりが のびる', bad: 'ふだん 走るのが 少し おそい', color: 0x7ee04a, sole: 0xffde3a, model: 'prop.shoe_spring', deco: 'spring', step: { kind: 'boing', c: 0x9cf05a, c2: 0xffe24a }, fx: { dive: 0.2, speed: 0.97 } },
      cosmo:   { name: 'コスモブーツ', reward: 'space', good: 'うちゅうで 足が 軽い・ふみこんで 打つ 球が 速い', bad: 'ほかの コートは いつもと 同じ', color: 0x6a4cff, sole: 0x1c1640, model: 'prop.shoe_cosmo', deco: 'star', step: { kind: 'star', c: 0xfff27a, c2: 0xb59cff }, fx: { space: 1.3, spaceT: 0.95 } },
      robo:    { name: 'ロボジェット', reward: 'rally30', good: 'フィーバーの あいだ 走るのが 速い', bad: 'フィーバーで ない ときは 少し おそい', color: 0xb8c4d6, sole: 0x384252, model: 'prop.shoe_robo', deco: 'jet', step: { kind: 'jet', c: 0xff9a2a, c2: 0x6ad8ff }, fx: { fever: 1.05, calm: 0.98 } },
      thunder: { name: 'サンダーダッシュ', capsule: true, good: '走りだしが 速い', bad: '止まる とき 少し すべる', color: 0x2a2a38, sole: 0xffd31a, model: 'prop.shoe_thunder', deco: 'bolt', step: { kind: 'spark', c: 0xffe14a, c2: 0xffffff }, fx: { start: 1.15, stop: 0.9 } },
      pegasus: { name: 'ペガサスウイング', capsule: true, good: '後ろへ 走るのが 速い（ロブに 強い）', bad: '前へ 走るのが 少し おそい', color: 0xffffff, sole: 0x8cc8ff, model: 'prop.shoe_pegasus', deco: 'wing', step: { kind: 'feather', c: 0xffffff, c2: 0x9fd4ff }, fx: { back: 1.05, fwd: 0.96 } },
    },
    // CPU の ギア（G-2b・docs/gear.md）：タワーの 階は js/stages.js の TOWER の gear・トーナメントは CUPS の gear（回ごとに 0 なし・1 ラケット・2 ラケットと くつ）
    //   cpuFav：キャラに にあう ギア［ラケット, くつ］。トーナメント・サバイバルの 相手が もつ（null：もたない。フワリの くつは すその 下に 浮く：G-3）
    //   CPU では ジャストの 効き目（justAdd・rhythm・miracleWin・hardWin）は 効かない ので、それだけの ギア（リズムスター・カウンターシールド）は もたせない
    //   フリー対戦・練習・タイトルの デモの CPU は ギア なし
    cpuFav: {
      yu: ['big', 'feather'], gaku: ['magma', 'spring'], haru: ['banana', 'thunder'], rin: ['banana', 'pegasus'],
      kage: ['big', 'thunder'], rex: ['magma', 'spike'], rui: ['banana', 'pegasus'], robo: ['big', 'robo'],
      mio: ['big', 'feather'], king: ['gold', 'spike'], dragon: ['dragon', 'spring'], ghost: ['banana', 'pegasus'],
    },
    sparkN: 8,            // ラケットの spark：打った ときの つぶの 数
    spaceHint: 'うちゅうコートで 1回 勝つ', // reward：'space' の 手に 入れ方（ほかの ごほうびは トロフィーの hint を 出す）
    shoeFit: 1.12,        // くつの 大きさ：もとの 足の はこの 何ばいか（はき口が 足首の すきまを かくす）
    shoeCut: 0.5,         // もとの くつを 描かない 高さ：足の 点の いちばん上 ＋ 足の 高さ × これ（もとの 姿勢で。js/shoes.js）
    shoeTop: 0.25,        // Tripo の くつの 上の はし：きる 高さ ＋ 足の 高さ × これ まで とどく ように、たてに のばす（脚の 切り口を かくす）
    shoeTall: 1.5,        // たてに のばすのは 何ばいまで（形が くずれない ように）
    // 足元の つぶ（G-3）：every m 走る ごとに n こ（自分）・nCpu こ（CPU）。min：これより ゆっくりは 出さない（m/秒）。dive：とびこむ ときの こ数。shop：おみせ・ギアの まどで はいた ときの こ数
    stepFx: { every: 0.55, min: 1.6, n: 2, nCpu: 1, dive: 10, shop: 14 },
  },

  // 得点のあとのアップ（カットイン）：勝った人を、正面の低いところから見上げる。少しずつ回りこみながら近づく
  //   [はじめ, おわり] の組は、カットインのあいだに変わっていく値
  cutin: {
    start: 0.35,          // 得点から何秒でカメラが動きはじめるか
    dur: 1.4,             // 回りこむ時間（秒）
    dist: [3.4, 2.7],     // 正面からの距離（m）
    side: [1.3, 0.6],     // 横へのずれ（コートのまん中の側へ。m）
    camY: [0.5, 0.65],    // カメラの高さ（m）
    lookY: 1.35,          // 見る高さ（胸のあたり。m）
    skipAfter: 0.5,       // カットインが始まってこの秒数のあとは、画面を押すとつぎへ進む
    confetti: 45,         // 自分が勝ったとき、頭の上から出す紙ふぶきの数
    fill: 1.2,            // カットインのあいだ、正面から足す光の強さ（下から見上げると顔が暗くなるので）
  },

  // Tripo のモデル（assets/models。一覧は assets/pipeline.json）を置くときの数字
  //   モデルの大きさはマニフェストの height でそろえてある。ここはゲームの中の置き方だけ
  models: {
    charHeight: 1.89,     // 骨入りのキャラ（ユウ・ガク・ハル・リン）の身長。キャラの height（js/avatar.js の CHARACTERS）倍。ユウ（1.0）は前のユウと同じ
    charBlend: 0.2,       // 動き（待つ・走る）を切りかえる時間（秒）
    // ラケットの にぎり方（骨入りの キャラの 右手。js/mixamo.js）。長さは 手首 → 指の つけね（L）の 何倍か
    //   前は グリップの はしを 手首に 置き、指の 向きに まっすぐ のばして いた（手の甲から 生えて 見えた）
    grip: {
      tilt: 55,           // グリップが 手のひらを ななめに 横切る 角度（度）。指の 向きから 人さし指の 側へ
      wrist: 0.65,        // そのうち 手首を まげて うけもつ わり（1 ＝ ラケットの 向きは 前と 同じ。のこりは ラケットが 少し 人さし指の 側へ）
      along: 0.95,        // にぎる 場所：手首から 指の つけねへ（×L）
      palm: 0.28,         // にぎる 場所：手のひらの 側へ（×L）
      butt: 0.42,         // グリップの はしが にぎる 場所から 小指の 側へ 出る 長さ（×L）
      curl: [1.25, 1.35, 0.85], // 指を まげる 角度（つけね・まん中・先。ラジアン）。人さし指〜小指
      thumb: [0.35, 0.55, 0.45], // おや指を まげる 角度
    },
    faceDY: { yu: 0.17, gaku: 0.17, haru: 0.17, rin: 0.17, kage: 0.17, rex: 0.22, robo: 0.2, dragon: 0, ghost: -0.12 }, // 顔写真：頭の骨から顔のまん中までの高さ（キャラごと）
    faceFar: { rex: 1.5, robo: 1.3, dragon: 1.8, ghost: 1.7 }, // 顔写真：カメラの遠さ（1 ＝ ふつう。頭の大きいキャラは大きく）
    // おばけ（フワリ）の体：高さ（m）・すその高さ（地面から うく m）・前後（m）・ふわふわの はば（m）と速さ（1秒の回数）
    //   うでは見えない（ラケットは念力で振る）：肩のはば・うでの長さ（ふつうの何倍。ラケットが体の横に出る）
    //   psy：念力の色・ラケットの光の大きさ（m）・つぶの数（体 → ラケット）と速さ（1秒に何回とどく）・つぶの大きさ（m）・つぶの出る所（体の高さの何倍 外）
    //        待つときの強さ（振るときが 1）・体が光る強さ（振るとき）・ラケットのフレームが光る強さ（待つとき）
    // shoe（G-3）：ギアの くつは すその 下に ふわふわ 浮く。len：くつの 長さ（m）・x：左右の はなれ・y：すそから 下へ（くつの 上の はし）・bob／hz：上下の ゆれ・step：走る ときに 交互に 上がる 高さ
    ghost: { height: 1.2, float: 0.36, dz: 0, bob: 0.05, bobHz: 0.8, shoulder: 2.4, arm: 1.15,
      shoe: { len: 0.2, x: 0.12, y: 0.09, bob: 0.025, hz: 1.1, step: 0.05 },
      psy: { color: 0xa45cff, glow: 0.72, dots: 8, speed: 1.4, dot: 0.13, from: 0.3, idle: 0.35, body: 0.32, racket: 0.3 } },
    umpireSeat: { y: 1.79, z: 0.2 },  // 審判台（高さ 3.0m）の席の高さと、審判の前後の位置（台の正面の向きで）
    scoreScreen: { y: 4.55, z: 0.2, w: 5.0, h: 2.5 }, // スコアボード（高さ 7.0m）の画面のまん中の高さ・前に出す量・大きさ
    crowdHop: 0.15,       // 得点したときに観客がはねる高さ（いすごと）
    wave: { speed: 1.9, width: 0.45, lift: 0.4 }, // 観客のウェーブ：まわる速さ（1秒あたりの角度）・立つはば（角度）・立つ高さ（m）
    nearStand: { z: 32.5, rows: 4, width: 22 }, // 手前の観客席（自分のうしろ）：いちばん前の段の位置（ふだんのカメラより うしろ）・段の数・はば（m）
    // よるの照明塔のランプ（js/stadium.js）：塔の頭（はば 約5.8m・高さ 8.5〜14m の箱）のコート側の面に、光の玉を ならべる
    //   face：柱からコート側の面までの距離（m）・cols・rows：玉の横の位置・高さ（m）・core：玉の大きさ・halo：かさ（ぼんやりした光）の大きさ・高さ・こさ
    lamps: { face: 3.45, cols: [-1.8, 0, 1.8], rows: [9.5, 10.9, 12.3, 13.6], core: 1.5, halo: 12, haloY: 11.5, haloAlpha: 0.4, color: 0xfff3d8 },
    // よるの ランプが 点く 演出（消えていた所から）：delay 秒 まって、塔ごとに gap 秒 おくれて「ガチャン」。flick 秒 点いて dim まで 暗く → 点く
    lampsOn: { delay: 0.25, gap: 0.3, flick: 0.07, dim: 0.15 },
  },

  // 画面の仕上げ（ポストプロセス：js/post.js）。assets/lookdev/default.json があれば、その post・renderer の値が上書きする
  // GPU の 絵の 大きさ（VS-1c・docs/quality-up.md）：canvas で 描く 大きな 絵を、見た目が ほぼ かわらない ところまで 小さく する（描く 形は そのまま、絵の 点の 数だけ へらす）
  //   scenery：遠くの 景色の 筒（よこ・たての 倍率。4096×512 → 4096×256。たては よこの 3ばい 細かかった：1m あたり よこ 6点・たて 20点）。ビーチの 島・うちゅうの 山も 同じ
  //   boards：看板（4096×256 → 2048×128。1m あたり 256点 → 128点。試合の カメラでは 1m が 画面の 65点くらい）
  //   flagPx：トロフィーの 絵（旗・ずかんの 棚の 名札）の 1こまの 点の 数（128 → 64。1536×640 → 768×320）
  //   envWidth：空の 光（HDRI）を 映りこみ用の 絵（PMREM）に する 前に、この はばまで 小さく する（1024 → 512。PMREM 6MB → 1.5MB）。0 で そのまま
  texSize: { scenery: [1, 0.5], boards: 0.5, flagPx: 64, envWidth: 512 },
  post: {
    toneMapping: 'None',  // トーンマップ（None・Linear・Reinhard・ACESFilmic・AgX）。Phase 1 からは assets/lookdev/default.json の値（ACESFilmic）が上書きする
    exposure: 1.0,
    aoRadius: 1.5, aoIntensity: 2.0, aoFalloff: 1.0, aoQuality: 'Medium', // AO：足元・柱・つなぎ目のうすい陰
    bloomIntensity: 0.4, bloomThreshold: 0.92, bloomSmoothing: 0.15,       // Bloom：明るいところだけ光がにじむ
    vignetteOffset: 0.35, vignetteDarkness: 0.35,                           // 四隅を少し暗く
    alphaGamma: 1.4,      // 半とうめいの重ね（レーン・軌道など）を、ポストプロセスなしのときと同じくらいの見え方に（1＝そのまま）
    // 「なし」「いちばん軽い」：ポストプロセスと同じ色の仕上げ（assets/lookdev/default.json の grade）に、これを足す（AO・ビネットがないぶん、少しくっきり）
    offGrade: { saturation: 0.04, contrast: 0.03 },
    // 画質（タイトルで選ぶ）。pixelRatio：画面の細かさの上限（iPad は 2）・shadowSize：影の絵の大きさの上限（VS-1：軽い・なし は 1024。GPU の絵 12MB へる・描く 画素も 4分の1）
    quality: {
      high:   { label: '高',     ao: true,  aoHalfRes: false, post: true,  pixelRatio: 2, shadowSize: 2048 },
      normal: { label: 'ふつう', ao: true,  aoHalfRes: true,  post: true,  pixelRatio: 1.5, shadowSize: 2048 },
      light:  { label: '軽い',   ao: false, aoHalfRes: true,  post: true,  pixelRatio: 1.25, bloomScale: 0.5, aa: 'fxaa', shadowSize: 1024 }, // Bloom は半分の大きさ・ジャギー消しは FXAA（1回で描ける）
      off:    { label: 'なし',   ao: false, aoHalfRes: true,  post: false, pixelRatio: 1.5, shadowSize: 1024 }, // 2 だと Retina の画面ぜんぶを描くので重い（12/5：古い iPad mini でカクカク）
      lowest: { label: '一番軽い', ao: false, aoHalfRes: true, post: false, pixelRatio: 1, shadows: false, lite: true }, // 古いタブレット用：影なし・観客と木を へらす・画面を あらく
    },
    maxHDR: 32,             // 光の量の上限（これより明るい点は、Bloom の前にここまで下げる。こわれた点 NaN・無限大は黒に）
    // 黒い画面の見はり：組み直してから every コマごとに、画面のまん中あたり12点の明るさを見る（count 回まで）
    //   dark より暗く、ふつうに描いた画面の ratio 倍より暗いことが times 回つづいたら、その画質は使わない
    blackCheck: { every: 20, count: 8, dark: 0.12, ratio: 0.45, times: 2 },
    touchDefault: 'light',  // タブレット・スマホのはじめの画質（「じどう」のとき）。iPad で ふつう はギリギリ、軽い で軽快だった（2026-12-05）
    pcDefault: 'high',      // パソコンのはじめの画質
    minFps: 50,             // 「じどう」のとき：平均がこれより遅いか、
    slowFrame: 0.025,       //   この秒数より長くかかったコマ（コマ落ち）が
    maxSlow: 0.1,           //   この割合より多い状態が続いたら、画質を1段下げる（いちばん軽い まで）
    jumpBelow: 0.6,         //   平均が minFps のこの倍より遅いときは、2段いっぺんに下げる
    fpsWindow: 3,           // 何秒ごとに見るか
    warmup: 4,              // 画質を変えてから、測りはじめるまでの秒数（はじめの読みこみ・準備のぶん）
    // 動的な 細かさ（VS-1c）：「じどう」の 試合中だけ。window 秒の 平均が down fps より 遅いか、コマ落ちが maxSlow より 多いと、細かさを step 下げる（min まで）
    //   up fps 以上が upAfter 回 つづいたら step 上げる。上げて すぐ 遅く なったら、つぎに 上げるまで hold 秒 → 倍（holdMax まで）まつ
    //   floor：画面の 細かさ（1 CSS 画素に 何画素）を これより あらく しない。細かさを min まで 下げても minFps より 遅いとき、画質の 段を 下げる
    dynRes: { on: true, min: 0.7, step: 0.1, floor: 0.8, window: 1.5, down: 55, up: 59, maxSlow: 0.06, upAfter: 3, hold: 8, holdMax: 60 },
  },

  // 打った感じの演出（js/effects.js）
  fx: {
    hitstop: 0.04,        // ヒットストップ：つよく打ったとき・ジャストのとき、一瞬止まる長さ（秒）
    hitstopScale: 0.05,   // 止まっているあいだの時間の進み（0＝完全に止まる）
    ribbonTime: 0.22,     // ボールの帯の長さ（何秒ぶんの通り道）
    ribbonWidth: [0.04, 0.2], // 帯の太さ（遅い球〜速い球。m）
    ribbonSpeed: [10, 38],    // 帯の太さを変える、球の速さのはば（m/s）
    hitRing: 1.3,         // 打点の輪の広がる大きさ（m）
    dust: 10,             // バウンドの砂ぼこりの粒の数（いちばん強いバウンドのとき）
    dustColor: 0xd8c7a6,
    bloomSpecial: 2.2,    // 必殺ショットのとき、Bloom を何倍まで強めるか
    bloomPoint: 1.4,      // 得点のとき
    // 6-C ひっさつの衝撃：当たった瞬間に止まる → スロー（special.slowmo）。カメラは一瞬だけ小さく強くゆれ、帯は太く
    specialStop: 0.08,    // 止まる長さ（秒。ふつうのヒットストップ hitstop の倍）
    specialKick: 0.12,    // 当たった瞬間のカメラのゆれ（m）。型ごとの長いゆれ（specialKinds の shake）に足す
    specialKickTime: 0.15, // そのゆれが消えるまで（秒。止まる・スローでも、ほんとうの時間で）
    specialRibbon: 2.6,   // ひっさつの帯の太さ（ふつうの帯の何倍か。前は 1.8）
  },

  // 音（js/sound.js）。大きさは 1 ＝ そのまま
  sound: {
    ui: { ok: 0.55, back: 0.6, toggle: 0.45, text: 0.42, // UI-3：決める・もどる・切りかえ・大きな 文字 の 音の 大きさ
      noteBase: 523.25, scale: [0, 2, 4, 5, 7, 9, 11] }, // 音階の ロゴ：ド（C5）から ドレミファソラシ（半音の かず）。8つめから 1つ上の ド
    crowd: 0,             // 観客のざわめき：2つ作ったうちのどちらか（0・1。?crowd=1 で もう1つを ためせる）
    matchBgm: 0.6,        // 試合中の BGM の大きさ（メニューの BGM を 1 として）。効果音より小さく
    mpFade: 1.5,          // マッチポイントの曲へ切りかえる秒（もどるときも）
    duckHit: 0.75,        // 打つ音のとき、BGM をこの大きさまで少し下げる
    duckHitHold: 0.15,    //   下げておく秒
    duckCrowd: 0.55,      // 観客の声・審判のコールのとき
    duckCrowdHold: 1.4,
    hitLayer: { smash: 0.7, slice: 0.6, lob: 0.55, drop: 0.5 }, // 球種ごとの打つ音（ElevenLabs）を、録音の打つ音に重ねる大きさ
    just: 0.5,            // ジャストの「きらっ」
    voice: 0.6,           // キャラの 掛け声（ElevenLabs の 録音。sfx.cv_〜）
    // S-1 試合の 流れ（docs/sound-look.md）
    rally: { scale: [0, 2, 4, 7, 9], base: 523.25, top: 9, chord: 3, vol: 0.2 }, // ジャストの 音階：ド レ ミ ソ ラ（曲と ぶつからない 5つ）を ド（C5）から 1つずつ 上へ。top ばんめで 止まる・chord 回 続くと 和音
    amb: { between: 0.55, rally: 0.16, toss: 0.04 }, // 観客の ざわめき：ポイントの 合間・ラリー中・トスの「しーん」
    tossMusic: 0.8,       // トスの あいだ BGM を この 大きさまで 少し 下げる（1 で 下げない）
    navi: 0.9,            // ④ ロボマルの 声（ふきだし・はじめての れんしゅう）
    squeak: 0.32,         // シューズのキュッ
    // S-2 コートの 地面（12/14。docs/sound-look.md）：コート・雨ごとの はねる音（bnc_）・足音（step_）・飛びこみ（dive_）
    //   録音は assets/audio（ElevenLabs。その 地面の ときだけ 読む）。ないときは いまの 音（ハードの はねる 録音・その場で 作る 足音と 飛びこみ）
    //   ball：いまの ボールの 録音（ハード）を 重ねる 大きさ（地面の 音が あるとき）・bnc：地面の はねる音・step：足音・dive：飛びこみ
    //   録音は 平均の 大きさを そろえて あるので、ball と bnc の 2じょうの 和が 1 くらいだと ハードと 同じ 大きさ。足音は 1秒に 3回ほど 鳴るので 小さめ（キュッと 同じ くらい）
    //   squeak：シューズの「キュッ」に かける（クレー・砂は すべるので ほぼ 鳴らない・ぬれた コートは よく 鳴る）
    //   地面の 決め方：コートの ground（ビーチ＝sand・うちゅう＝space）→ 雨・かみなり（wet）→ コートの key（hard・clay・grass）
    ground: {
      hard:  { ball: 1,    bnc: 0,    step: 0.3,  dive: 0.7, squeak: 1 },
      clay:  { ball: 0.55, bnc: 0.8,  step: 0.32, dive: 0.8, squeak: 0.25 },
      grass: { ball: 0.45, bnc: 0.8,  step: 0.3,  dive: 0.7, squeak: 0.15 },
      sand:  { ball: 0.2,  bnc: 0.9,  step: 0.35, dive: 0.8, squeak: 0 },
      wet:   { ball: 0.6,  bnc: 0.7,  step: 0.32, dive: 0.8, squeak: 1.2 },
      space: { ball: 0.6,  bnc: 0.6,  step: 0.28, dive: 0.7, squeak: 0.5 },
    },
    // 足音・はねる音の 録音は、1本に 2〜3回 入って いたり、おわりが 長かったり する。はじめの 1回だけ、この 秒数までで 切って 鳴らす
    groundCut: { step: 0.3, bnc: 0.45 },
    capsule: { crank: 0.45, crankRise: 0.02, drop: 0.7, open: 0.8 }, // なかまカプセル（ElevenLabs の 録音）：ハンドルの カチッ（1回ごとに crankRise ずつ 高く）・ころん・パカッ
    volumeStep: 10,       // せってい の「おんがく」「こうかおん」の目もり（%）
  },
};
