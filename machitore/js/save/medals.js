// メダルと、メダルの数で増える汽車の色。
// 取ったメダルは保存の medals に { メダルの id: 取った時刻（ミリ秒） } で残す
import { countRealVisits } from '../ui/real-visits.js';
import { myTowns } from './my-towns.js';
import { quizLog } from './quiz-log.js';
import { records } from './records.js';
import { store } from './storage.js';
import { countInZukan, zukan } from './zukan.js';

const visitedTownCount = () => countInZukan('towns', 'japan:') + countInZukan('towns', 'world:');

// 3つともそろえた三大めぐりの数。名前は '地図:三大めぐりの id:まちの id'
function completedTrioCount() {
  const townCounts = {};
  for (const key of Object.keys(zukan().trios)) {
    const [map, id] = key.split(':');
    const trio = `${map}:${id}`;
    townCounts[trio] = (townCounts[trio] || 0) + 1;
  }
  return Object.values(townCounts).filter((count) => count >= 3).length;
}

// [id, 絵文字, 名前, 取り方, [今の数, 必要な数] を返す関数]。id は保存データに入るので変えない
export const MEDALS = [
  ['play1', '🚂', 'はじめての たび', 'さいごまで 1回 {遊|あそ}ぶ', () => [zukan().plays, 1]],
  ['play10', '🎒', 'たびの たつじん', '10回 {遊|あそ}ぶ', () => [zukan().plays, 10]],
  ['win1', '🏆', 'はじめての 1{位|い}', '1{位|い}に なる', () => [zukan().wins, 1]],
  ['town10', '📍', '10の まち', '10の まちに 行く', () => [visitedTownCount(), 10]],
  ['town50', '🗺️', '50の まち', '50の まちに 行く', () => [visitedTownCount(), 50]],
  ['town150', '🌏', '150の まち', '150の まちに 行く', () => [visitedTownCount(), 150]],
  ['mark5', '📸', 'カメラマン', 'ランドマークの {写真|しゃしん}を 5まい', () => [countInZukan('marks'), 5]],
  [
    'mark20',
    '🎞️',
    '{写真|しゃしん}{家|か}',
    'ランドマークの {写真|しゃしん}を 20まい',
    () => [countInZukan('marks'), 20],
  ],
  ['shop50', '🏪', 'お買いもの 名人', '50しゅるいの お店を 買う', () => [countInZukan('shops'), 50]],
  ['star1', '🌟', 'まちの スター', '1つの まちの お店を ぜんぶ 買う', () => [records().star, 1]],
  ['friend1', '🐾', 'はじめての なかま', 'まちの なかまに 来て もらう', () => [countInZukan('friends'), 1]],
  ['friend10', '🦌', 'なかまが いっぱい', 'なかま 10しゅるい', () => [countInZukan('friends'), 10]],
  ['local10', '📖', 'ものしり', 'ごとうち {出来事|できごと} 10しゅるい', () => [countInZukan('locals'), 10]],
  ['local50', '🎓', 'ものしり はかせ', 'ごとうち {出来事|できごと} 50しゅるい', () => [countInZukan('locals'), 50]],
  ['rainbow', '🌈', 'にじを つかまえた', 'にじいろ{列車|れっしゃ}に {追|お}いつく', () => [records().rainbow, 1]],
  ['trio1', '🗾', '三大めぐり', '「三大〇〇」を 1つ そろえる', () => [completedTrioCount(), 1]],
  ['item20', '💊', 'カプセル はかせ', 'カプセルを 20しゅるい あつめる', () => [countInZukan('items'), 20]],
  ['quiz50', '❓', 'クイズ 50{問|もん}', 'クイズに 50{問|もん} せいかい', () => [quizLog().ok, 50]],
  ['perfect', '💯', 'パーフェクト', 'クイズとっくんで 10{問|もん} ぜんぶ せいかい', () => [records().perfect, 1]],
  ['safe3', '☂️', 'そなえ 名人', '天気から お店を 3回 {守|まも}る', () => [records().safe, 3]],
  ['dream', '🗼', 'ゆめの タワー', 'ゆめの タワーを たてる', () => [records().dream, 1]],
  ['abroad', '✈️', '日本から {世界|せかい}へ', '日本の つづきで {世界|せかい}を めぐる', () => [records().abroad, 1]],
  ['coop', '🤝', 'みんなの 力', '「みんなで」の めあてに とどく', () => [records().coop, 1]],
  ['mine', '🏠', 'えきちょう さん', 'じぶんの えきを 作る', () => [myTowns().length, 1]],
  ['ms10', '📌', 'よりみち 名人', 'よりみち ミッションを 10こ クリア', () => [records().ms || 0, 10]],
  ['earth', '🌐', '{地球|ちきゅう} 1しゅう', 'ぜんぶで 4万km {旅|たび}する', () => [records().km || 0, 40000]],
  [
    'all47',
    '🗾',
    '47 せいは',
    '47の {都道府県|とどうふけん}を ぜんぶ {通|とお}る',
    () => [countInZukan('areas', 'japan:'), 47],
  ],
  ['nation30', '🌍', '30か国', '30の 国を {通|とお}る', () => [countInZukan('areas', 'world:'), 30]],
  ['why10', '💡', 'なぜ？ はかせ', 'お店の「なぜ ここ？」を 10こ 聞く', () => [countInZukan('whys'), 10]],
  ['why100', '🔎', 'なぜ？ 大はかせ', 'お店の「なぜ ここ？」を 100こ 聞く', () => [countInZukan('whys'), 100]],
  ['real1', '🥇', '本ものの {旅人|たびびと}', '「本当に 行った！」を 1つ', () => [countRealVisits(), 1]],
  ['real10', '👑', '本ものの {旅|たび} 名人', '「本当に 行った！」を 10こ', () => [countRealVisits(), 10]],
].map(([id, icon, name, text, now]) => ({ id, icon, name, text, now }));

export const medals = () => store.get('medals', {});

// 条件を満たしたメダルを記録し、新しく取った物を返す
export function checkMedals() {
  const owned = medals();
  const added = MEDALS.filter((medal) => {
    if (owned[medal.id]) return false;
    const [count, needed] = medal.now();
    return count >= needed;
  });
  if (added.length) {
    for (const medal of added) owned[medal.id] = Date.now();
    store.set('medals', owned);
  }
  return added;
}

// 汽車の色。need は必要なメダルの数。body は車体、lite は明るい所、dark は濃い所の色。
// 「きほん」は色を持たず、プレイヤーの色で塗る
export const SKINS = [
  { id: '', name: 'きほん', need: 0 },
  { id: 'sakura', name: 'さくら', need: 1, body: '#ff9ec4', lite: '#fff0f6', dark: '#c75d8a' },
  { id: 'wave', name: 'なみ', need: 2, body: '#38b6e8', lite: '#e6fbff', dark: '#1b6f9c' },
  { id: 'lemon', name: 'レモン', need: 4, body: '#ffe03d', lite: '#fffbd6', dark: '#c79a00' },
  { id: 'leaf', name: 'わかば', need: 6, body: '#7ed957', lite: '#f0ffe3', dark: '#3f8f2c' },
  { id: 'maple', name: 'もみじ', need: 8, body: '#ff7a2f', lite: '#ffe6b3', dark: '#a63a12' },
  { id: 'choco', name: 'チョコ', need: 10, body: '#8a5a3b', lite: '#ffe9cf', dark: '#4d2f1e' },
  { id: 'grape', name: 'ぶどう', need: 12, body: '#9b6bff', lite: '#f1e8ff', dark: '#5a34a8' },
  { id: 'snow', name: 'ゆき', need: 14, body: '#f7fbff', lite: '#bfe6ff', dark: '#7aa9cc' },
  { id: 'night', name: 'よぞら', need: 17, body: '#24306b', lite: '#ffe27a', dark: '#121a40' },
  { id: 'gold', name: 'きん', need: 20, body: '#ffc83a', lite: '#fff6c9', dark: '#a8730a' },
  { id: 'rainbow', name: 'にじ', need: 24, body: '#ff5d73', lite: '#ffe14d', dark: '#3b7bff' },
];

export function unlockedSkins() {
  const medalCount = Object.keys(medals()).length;
  return SKINS.filter((skin) => medalCount >= skin.need);
}
