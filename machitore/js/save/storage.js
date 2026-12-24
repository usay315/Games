// 端末への保存（localStorage）の読み書き。値は JSON で、端末の外には送らない。
//
// 実際のキーには、下の名前の前に「machitore.」が付く。
// 名前と中身の形は変えない。変えると、遊んでいる子どもの記録や対戦の続きが読めなくなる。項目を足すのはよい。
//
//   名前      読み書きするファイル  中身
//   save      saves.js          対戦の続きの1つ目。対戦の状態（state）に、保存した時刻 savedAt を足した物
//   save2     saves.js          同じく2つ目
//   save3     saves.js          同じく3つ目
//   zukan     zukan.js          ずかん。集めた物ごとの回数、遊んだ回数、1位の回数
//   rec       records.js        記録室。最高記録と、最近の対戦の結果
//   trips     trips.js          旅のしおり。最近の対戦の道のり（新しい順に5つまで）
//   medals    medals.js         メダル。{ メダルの id: 取った時刻 }
//   quiz      quiz-log.js       クイズの成績と、間違えた問題
//   mine      my-towns.js       じぶんのえき（3つまで）
//   settings  settings.js       設定
//   feat      features.js       出会った遊びの種類。{ CONFIG.features の名前: 1 }
//   tix       tickets.js        旅のきっぷの枚数と、取りかえた品物
//   volume    sound/sound.js    音量。{ music, sfx }（0〜1）
//   real      ui/               「本当に行った！」の印。{ '地図:まちの id': 日付 }
//   setup     ui/               新しい対戦の画面で最後に選んだ設定
//   train     ui/               クイズとっくんで最後に選んだ地図とむずかしさ。{ map, lv }
//   zmap      ui/               ずかんで最後に見た地図
//   ztab      ui/               ずかんで最後に見たタブ
//   seen      play/             最初の1回だけ出す説明のうち、もう見た物。{ マスの種類など: 1 }
//   watch     play/play-log.js  遊びの記録（新しい順に5つまで）
//   speed     scene/speed-test.js  速さの計測の、最後の結果
const PREFIX = 'machitore.';

export const store = {
  // 保存がないとき、null のとき、読めないとき（中身がこわれている、保存が禁止されている）は fallback を返す
  get(key, fallback) {
    try {
      return JSON.parse(localStorage.getItem(PREFIX + key)) ?? fallback;
    } catch {
      return fallback;
    }
  },

  // 保存できたら true。空きが足りないときなどは false
  set(key, value) {
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  },

  del(key) {
    try {
      localStorage.removeItem(PREFIX + key);
    } catch {
      // 保存が禁止されている端末では、消す物もない
    }
  },
};

// 記録に付ける日付。例：2026/4/1
export const formatDay = (day) => `${day.getFullYear()}/${day.getMonth() + 1}/${day.getDate()}`;
